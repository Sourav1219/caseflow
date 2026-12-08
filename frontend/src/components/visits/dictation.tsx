"use client";

/**
 * Voice dictation for large text boxes: the Web Speech API in Indian English (en-IN). Words still being
 * recognised show live under the box; each finished phrase is appended to the text. The mic button is
 * not rendered where the browser has no speech recognition (e.g. Firefox).
 */
import { MicIcon, MicOffIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMounted } from "@/hooks/use-mounted";
import { cn } from "@/lib/utils";
import { TEXT_MAX } from "@/lib/validation";

interface RecognitionResult {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}
interface RecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: ArrayLike<RecognitionResult>;
}
interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: Event & { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

export function useDictation(onPhrase: (text: string) => void) {
  const mounted = useMounted();
  const supported = mounted && recognitionConstructor() !== undefined;
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const recognition = useRef<Recognition | null>(null);
  const latest = useRef(onPhrase);

  useEffect(() => {
    latest.current = onPhrase;
  });
  useEffect(() => () => recognition.current?.abort(), []);

  const stop = () => recognition.current?.stop();
  const start = () => {
    const Constructor = recognitionConstructor();
    if (!Constructor) return;
    const instance = new Constructor();
    instance.lang = "en-IN";
    instance.continuous = true;
    instance.interimResults = true;
    instance.onresult = (event) => {
      let pending = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) latest.current(result[0].transcript.trim());
        else pending += result[0].transcript;
      }
      setInterim(pending);
    };
    instance.onend = () => {
      setListening(false);
      setInterim("");
      recognition.current = null;
    };
    instance.onerror = () => instance.stop();
    recognition.current = instance;
    instance.start();
    setListening(true);
  };

  return { supported, listening, interim, toggle: listening ? stop : start };
}

type DictationTextareaProps = Omit<ComponentProps<typeof Textarea>, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
};

/** A textarea with a mic button (top right) that appends what the doctor says. */
export function DictationTextarea({ value, onValueChange, className, ...props }: DictationTextareaProps) {
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  });
  const dictation = useDictation((phrase) => {
    if (!phrase) return;
    const current = valueRef.current;
    const joiner = current && !/\s$/.test(current) ? " " : "";
    onValueChange(`${current}${joiner}${phrase}`.slice(0, props.maxLength ?? TEXT_MAX)); // as typing would
  });
  const interimId = useId();

  return (
    <div className="relative">
      <Textarea
        {...props}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        aria-describedby={dictation.listening ? interimId : props["aria-describedby"]}
        className={cn(dictation.supported && "pr-12", className)}
      />
      {dictation.supported ? (
        <Button
          type="button"
          size="icon-sm"
          variant={dictation.listening ? "secondary" : "ghost"}
          aria-pressed={dictation.listening}
          aria-label={dictation.listening ? "Stop dictation" : "Dictate (English, India)"}
          title={dictation.listening ? "Stop dictation" : "Dictate (English, India)"}
          onClick={dictation.toggle}
          className="absolute top-1.5 right-1.5"
        >
          {dictation.listening ? (
            <span className="relative grid place-items-center">
              <MicOffIcon />
              <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-status-urgent-text motion-safe:animate-pulse" />
            </span>
          ) : (
            <MicIcon />
          )}
        </Button>
      ) : null}
      {dictation.listening ? (
        <p id={interimId} aria-live="polite" className="mt-1.5 min-h-4 text-xs text-ink-muted italic">
          {dictation.interim || "Listening…"}
        </p>
      ) : null}
    </div>
  );
}

/** Photo, or initials when there is none (or it can't be loaded). */
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/components/shell/user-menu";
import { cn } from "@/lib/utils";

export function PatientAvatar({
  name,
  photoUrl,
  className,
}: {
  name: string;
  photoUrl?: string | null;
  className?: string;
}) {
  return (
    <Avatar className={className}>
      {photoUrl ? <AvatarImage src={photoUrl} alt="" /> : null}
      <AvatarFallback className={cn("text-xs", className && "text-[length:inherit]")}>
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

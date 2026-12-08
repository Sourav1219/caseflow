"use client";

/** The staff profile (admin, doctor, reception): the ID badge beside signing in, and the save bar. */
import { ProfileSaveBar } from "./profile-save-bar";
import { SignInPanel } from "./sign-in-panel";
import { StaffBadge } from "./staff-badge";
import { useProfileDraft } from "./use-profile-draft";

export function ProfilePage() {
  const form = useProfileDraft();
  return (
    <div className="pb-24">
      <div className="grid items-start gap-6 lg:grid-cols-[25rem_minmax(0,28rem)] lg:justify-center">
        <StaffBadge form={form} />
        {/* Level with the badge below its lanyard. */}
        <div className="lg:pt-8">
          <SignInPanel />
        </div>
      </div>
      <ProfileSaveBar form={form} />
    </div>
  );
}

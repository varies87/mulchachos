"use client";

import { count, track } from "@/lib/pixel";

// "?&body=" works on both iPhone and Android.
export const SMS_LINK =
  "sms:+12147087503?&body=" +
  encodeURIComponent("Hi! Here are photos of my beds for an estimate. My address is ");

export default function TextUs({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <a href={SMS_LINK} onClick={() => { track("Contact", { method: "sms" }); count("Text tapped"); }} className={className}>
      {children}
    </a>
  );
}

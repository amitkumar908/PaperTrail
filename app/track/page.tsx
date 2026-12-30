import type { Metadata } from "next";
import { Tracking } from "@/components/Tracking";

export const metadata: Metadata = { title: "Track your order | PaperTrail" };
export default function TrackingPage() {
  return <Tracking />;
}

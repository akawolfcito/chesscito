"use client";

import dynamic from "next/dynamic";
import { useState, type ComponentProps } from "react";
import { PeonesHintButton } from "@/components/peones/peones-hint-button";

const GetPeonesSheet = dynamic(
  () => import("@/components/payments/get-peones-sheet").then((module) => module.GetPeonesSheet),
  { ssr: false },
);

type Props = Omit<ComponentProps<typeof PeonesHintButton>, "onTopUp">;

/** Keep the exercise mounted during checkout. The payment rail is only mounted
 * after an explicit top-up tap; purchase completion never spends on a hint. */
export function ExerciseHint(props: Props) {
  const [topUpOpen, setTopUpOpen] = useState(false);

  return (
    <>
      <PeonesHintButton {...props} onTopUp={() => setTopUpOpen(true)} />
      {topUpOpen ? (
        <GetPeonesSheet open onOpenChange={setTopUpOpen} purpose="hint" />
      ) : null}
    </>
  );
}

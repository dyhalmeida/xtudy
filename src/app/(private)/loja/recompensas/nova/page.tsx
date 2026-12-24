import type { Metadata } from "next";
import { Suspense } from "react";

import { BackLink } from "@/app/(private)/catalogo/_components/back-link";
import { RewardForm } from "@/components/reward-form/reward-form";

import { REWARD_FORM_LIMITS } from "../../_components/reward-form-data";
import { createRewardFromStore } from "../../actions";

export const metadata: Metadata = { title: "Criar recompensa · Xtudy" };

export default function NewRewardPage() {
  return (
    <>
      <BackLink href="/loja" label="Loja" />
      <header className="flex flex-col gap-1">
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          Criar recompensa
        </h1>
        <p className="text-muted-foreground">
          Defina o que você se concede e quanto XP isso custa.
        </p>
      </header>
      <Suspense fallback={null}>
        <RewardForm
          action={createRewardFromStore}
          initialValues={{
            name: "",
            icon: "",
            priceXp: "",
            minStudyMinutes: "",
            weekdays: [],
          }}
          limits={REWARD_FORM_LIMITS}
          submitLabel="Criar recompensa"
        />
      </Suspense>
    </>
  );
}

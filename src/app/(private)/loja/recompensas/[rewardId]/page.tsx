import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BackLink } from "@/app/(private)/catalogo/_components/back-link";
import { LOADING_NOTICE } from "@/app/(private)/catalogo/_components/loading-notice";
import { ConfirmDelete } from "@/app/(private)/jornadas/_components/confirm-delete";
import { RewardForm } from "@/components/reward-form/reward-form";
import { requireSignedIn } from "@/server/auth/session";

import { REWARD_FORM_LIMITS } from "../../_components/reward-form-data";
import { deleteRewardFromStore, updateRewardFromStore } from "../../actions";

export const metadata: Metadata = { title: "Editar recompensa · Xtudy" };

type TRewardPageProps = PageProps<"/loja/recompensas/[rewardId]">;

export default function EditRewardPage({ params }: TRewardPageProps) {
  return (
    <>
      <BackLink href="/loja" label="Loja" />
      <header className="flex flex-col gap-1">
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          Editar recompensa
        </h1>
        <p className="text-muted-foreground">
          As compras que você já fez continuam com o nome e o preço de quando
          foram feitas.
        </p>
      </header>
      <Suspense fallback={LOADING_NOTICE}>
        <EditReward params={params} />
      </Suspense>
    </>
  );
}

async function EditReward({ params }: Pick<TRewardPageProps, "params">) {
  const [{ rewardId }, { learner, application }] = await Promise.all([
    params,
    requireSignedIn(),
  ]);
  const reward = await application.readReward(learner, new Date(), {
    rewardId,
  });
  if (!reward) notFound();

  return (
    <>
      <RewardForm
        action={updateRewardFromStore}
        hiddenFields={{ rewardId: reward.id }}
        initialValues={{
          name: reward.name,
          icon: reward.icon,
          priceXp: String(reward.priceXp),
          minStudyMinutes:
            reward.minStudyMinutesToday === null
              ? ""
              : String(reward.minStudyMinutesToday),
          weekdays: reward.allowedWeekdays ?? [],
        }}
        limits={REWARD_FORM_LIMITS}
        submitLabel="Salvar alterações"
      />
      <ConfirmDelete
        action={deleteRewardFromStore}
        fields={{ rewardId: reward.id }}
        summary="Excluir recompensa"
        confirmLabel="Excluir recompensa"
      >
        <p>
          Excluir “{reward.name}” a tira da loja. As compras já feitas ficam no
          histórico, e uma recompensa inicial excluída não volta.
        </p>
      </ConfirmDelete>
    </>
  );
}

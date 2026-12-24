import { ACCESS_RESTRICTED } from "@/server/auth/access-restricted";

type SignInNoticeProps = {
  /** The `error` code Better Auth appends when a sign-in fails. */
  error: string | undefined;
};

/** Explains why the last sign-in attempt did not go through. */
export function SignInNotice({ error }: SignInNoticeProps) {
  if (!error) return null;

  if (error === ACCESS_RESTRICTED) {
    return (
      <section
        role="alert"
        aria-labelledby="acesso-restrito"
        className="max-w-sm text-center"
      >
        <h2 id="acesso-restrito" className="font-semibold text-xl">
          Acesso restrito
        </h2>
        <p>
          Esta conta do GitHub não está na lista de acesso do Xtudy. Por
          enquanto, só contas autorizadas podem entrar.
        </p>
      </section>
    );
  }

  return (
    <p role="alert" className="max-w-sm text-center">
      Não foi possível entrar. Tente novamente.
    </p>
  );
}

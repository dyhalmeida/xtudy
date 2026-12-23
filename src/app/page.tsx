const broken: number = "not a number";

export default function Home() {
  debugger;
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <h1 className="text-center font-heading font-semibold text-4xl tracking-tight">
        Temp failing commit {broken}
      </h1>
    </main>
  );
}

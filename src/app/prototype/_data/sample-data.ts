/**
 * Invented sample data for the visual prototype. No real Course, Course Map
 * or Learner is described here, and every link points at example.com.
 * The whole `/prototype` route, this file included, will be deleted once the
 * real areas exist.
 */

import type { ICareerLevel } from "@/components/career-level-card/career-level.types";
import { careerLevelProgress } from "@/components/career-level-card/career-level-progress";
import type { IConsistencyDay } from "@/components/consistency-panel/consistency-panel.types";
import type { ICatalogCourse } from "@/components/course-card/catalog.types";
import type {
  IJourneyLesson,
  IJourneyModule,
  IJourneyPhase,
  TLessonType,
} from "@/components/phase-list/journey.types";
import type { IPurchase } from "@/components/purchase-history/purchase.types";
import type { IReward } from "@/components/reward-card/reward.types";
import { addDays } from "@/lib/calendar-day";

/** A Wednesday. Fixed, so the prototype renders the same on every visit. */
export const TODAY = "2026-12-23";
export const STUDY_MINUTES_TODAY = 20;

export const TOTAL_XP = 1840;
export const XP_BALANCE = 760;

export const CAREER_LEVELS: ICareerLevel[] = [
  { name: "Estagiário", track: "Início", minXp: 0 },
  { name: "Júnior I", track: "Júnior", minXp: 1200 },
  { name: "Júnior II", track: "Júnior", minXp: 2700 },
  { name: "Júnior III", track: "Júnior", minXp: 5700 },
  { name: "Pleno I", track: "Pleno", minXp: 7500 },
  { name: "Pleno II", track: "Pleno", minXp: 10800 },
  { name: "Sênior I", track: "Sênior", minXp: 15300 },
  { name: "Sênior II", track: "Sênior", minXp: 18600 },
  { name: "Sênior III", track: "Sênior", minXp: 21600 },
  { name: "Especialista", track: "Liderança técnica", minXp: 23700 },
  { name: "Staff", track: "Liderança técnica", minXp: 25800 },
  { name: "Principal", track: "Liderança técnica", minXp: 27600 },
];

export const CURRENT_CAREER_LEVEL = careerLevelProgress(CAREER_LEVELS, TOTAL_XP)
  .current.name;

// ---------------------------------------------------------------------------
// Consistency

const REST_DAYS_USED = ["2026-10-18", "2026-11-29", "2026-12-13"];
export const REST_DAYS_SCHEDULED = ["2026-12-26"];
export const REST_DAYS_IN_STOCK = 1;
export const REST_DAY_STOCK_LIMIT = 2;
export const REST_DAY_PRICE_XP = 240;

/** A small seeded generator, so the sample calendar never changes. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const BREAKS_RUN = new Set(["2026-08-23", "2026-09-14", "2026-12-10"]);

function buildConsistencyDays(): IConsistencyDay[] {
  const random = seededRandom(7);
  const rest = new Set([...REST_DAYS_USED, ...REST_DAYS_SCHEDULED]);
  const days: IConsistencyDay[] = [];

  for (let offset = -380; offset <= 3; offset++) {
    const date = addDays(TODAY, offset);
    if (rest.has(date)) {
      days.push({ date, studyMinutes: 0, isStudyDay: false, isRestDay: true });
      continue;
    }
    if (date > TODAY) continue;

    // Two runs are fixed: the best Streak, 21 days up to 13 Sep, and the
    // current one, from 11 Dec. The days around them stay empty.
    const inRun =
      date >= "2026-12-11" || (date >= "2026-08-24" && date <= "2026-09-13");
    const studies = inRun || (!BREAKS_RUN.has(date) && random() < 0.55);
    if (!studies) continue;

    const roll = random();
    let studyMinutes = Math.round(10 + roll * roll * 170);
    // Now and then a day with only texts or quizzes: a Study Day of 0 minutes.
    if (roll > 0.97) studyMinutes = 0;
    if (date === TODAY) studyMinutes = STUDY_MINUTES_TODAY;
    days.push({ date, studyMinutes, isStudyDay: true, isRestDay: false });
  }

  return days;
}

export const CONSISTENCY_DAYS = buildConsistencyDays();

/** Rest Days neither break a Streak nor add to it. */
function streaks(days: IConsistencyDay[]): { current: number; best: number } {
  const byDate = new Map(days.map((day) => [day.date, day]));
  let run = 0;
  let best = 0;
  let date = days[0]?.date ?? TODAY;

  while (date <= TODAY) {
    const day = byDate.get(date);
    if (day?.isStudyDay) {
      run += 1;
      best = Math.max(best, run);
    } else if (!day?.isRestDay && date !== TODAY) {
      run = 0;
    }
    date = addDays(date, 1);
  }

  return { current: run, best };
}

export const STREAK = streaks(CONSISTENCY_DAYS);

// ---------------------------------------------------------------------------
// Courses, Modules and the Active Journey

type TLessonSeed = [
  title: string,
  type: TLessonType,
  minutes: number | null,
  completedOn: string | null,
  group?: string,
];

let lessonCount = 0;

function lessons(seeds: TLessonSeed[]): IJourneyLesson[] {
  return seeds.map(([title, type, minutes, completedOn, group]) => {
    lessonCount += 1;
    const id = `aula-${lessonCount}`;
    return {
      id,
      title,
      type,
      durationMinutes: minutes,
      xp: type === "video" && minutes !== null ? Math.max(minutes, 1) : 10,
      url: `https://cursos.exemplo.com/aulas/${id}`,
      completedOn,
      group: group ?? null,
    };
  });
}

const terminal: IJourneyModule = {
  id: "terminal",
  title: "Terminal no dia a dia",
  courseTitle: "Linux na prática",
  lessons: lessons([
    ["Boas-vindas", "text", null, "2026-11-30", "Primeiros passos"],
    ["Preparando o ambiente", "video", 12, "2026-11-30", "Primeiros passos"],
    ["Navegando entre pastas", "video", 9, "2026-12-01", "Primeiros passos"],
    ["Permissões de arquivos", "video", 14, "2026-12-02", "Arquivos"],
    ["Processos e sinais", "video", 11, "2026-12-03", "Arquivos"],
    ["Questionário do módulo", "quiz", null, "2026-12-03", "Arquivos"],
  ]),
};

const shellScript: IJourneyModule = {
  id: "shell-script",
  title: "Automação com shell script",
  courseTitle: "Linux na prática",
  lessons: lessons([
    ["Variáveis e argumentos", "video", 8, "2026-12-05"],
    ["Condições e laços", "video", 12, "2026-12-06"],
    ["Projeto: script de backup", "link", null, "2026-12-08"],
  ]),
};

const gitBasics: IJourneyModule = {
  id: "git-basico",
  title: "Git básico",
  courseTitle: "Git e versionamento",
  lessons: lessons([
    ["Por que versionar", "text", null, "2026-12-11", "Começando"],
    ["O primeiro commit", "video", 9, "2026-12-12", "Começando"],
    ["Lendo o histórico", "video", 12, "2026-12-14", "Começando"],
    ["Branches", "video", 15, "2026-12-17", "Ramificações"],
    ["Merge sem medo", "video", 18, "2026-12-22", "Ramificações"],
    ["Rebase interativo", "video", 21, null, "Ramificações"],
    ["Resolvendo conflitos", "video", 16, null, "Ramificações"],
    ["Questionário do módulo", "quiz", null, null, "Ramificações"],
  ]),
};

const gitWorkflow: IJourneyModule = {
  id: "fluxos",
  title: "Fluxos de trabalho em equipe",
  courseTitle: "Git e versionamento",
  lessons: lessons([
    ["Pull requests", "video", 22, null],
    ["Revisão de código", "video", 17, null],
    ["Mensagens de commit", "text", null, null],
    ["Versionamento semântico", "video", 13, null],
  ]),
};

const sqlBasics: IJourneyModule = {
  id: "sql",
  title: "Consultas SQL",
  courseTitle: "SQL essencial",
  lessons: lessons([
    ["SELECT e filtros", "video", 19, null, "Consultas"],
    ["Ordenação e paginação", "video", 14, null, "Consultas"],
    ["Joins", "video", 26, null, "Relacionamentos"],
    ["Agregações", "video", 21, null, "Relacionamentos"],
    ["Exercícios guiados", "link", null, null, "Relacionamentos"],
  ]),
};

const modeling: IJourneyModule = {
  id: "modelagem",
  title: "Modelagem de dados",
  courseTitle: "SQL essencial",
  lessons: lessons([
    ["Entidades e relacionamentos", "video", 24, null],
    ["Normalização", "video", 31, null],
    ["Índices", "video", 18, null],
  ]),
};

const httpBasics: IJourneyModule = {
  id: "http",
  title: "HTTP por dentro",
  courseTitle: "APIs com HTTP",
  lessons: lessons([
    ["Requisição e resposta", "video", 16, null],
    ["Métodos e status", "video", 20, null],
    ["Cabeçalhos e cache", "video", 23, null],
    ["Questionário do módulo", "quiz", null, null],
  ]),
};

const restApis: IJourneyModule = {
  id: "rest",
  title: "Desenhando APIs REST",
  courseTitle: "APIs com HTTP",
  lessons: lessons([
    ["Recursos e rotas", "video", 18, null],
    ["Validação de entrada", "video", 22, null],
    ["Erros que ajudam", "video", 15, null],
    ["Documentação", "text", null, null],
  ]),
};

const architecture: IJourneyModule = {
  id: "arquitetura",
  title: "Camadas e fronteiras",
  courseTitle: "Arquitetura de software",
  lessons: lessons([
    ["Acoplamento e coesão", "video", 27, null],
    ["Camada de aplicação", "video", 33, null],
    ["Portas e adaptadores", "video", 29, null],
    ["Estudo de caso", "video", 41, null],
  ]),
};

export const ACTIVE_JOURNEY_TITLE = "Back-end do zero ao deploy";

export const JOURNEY_PHASES: IJourneyPhase[] = [
  {
    id: "fase-1",
    title: "Ambiente e terminal",
    status: "done",
    modules: [terminal, shellScript],
  },
  {
    id: "fase-2",
    title: "Git no dia a dia",
    status: "current",
    modules: [gitBasics, gitWorkflow],
  },
  {
    id: "fase-3",
    title: "Banco de dados relacional",
    status: "upcoming",
    modules: [sqlBasics, modeling],
  },
  {
    id: "fase-4",
    title: "APIs HTTP",
    status: "upcoming",
    modules: [httpBasics, restApis],
  },
  {
    id: "fase-5",
    title: "Arquitetura",
    status: "upcoming",
    modules: [architecture],
  },
];

// ---------------------------------------------------------------------------
// Catalog

function catalogModule(module: IJourneyModule) {
  return {
    id: module.id,
    title: module.title,
    lessons: module.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      type: lesson.type,
      durationMinutes: lesson.durationMinutes,
      group: lesson.group,
      isCompleted: lesson.completedOn !== null,
      isArchived: false,
    })),
  };
}

const gitCatalogModule = catalogModule(gitBasics);
// Removed from the original platform after being completed.
gitCatalogModule.lessons.splice(3, 0, {
  id: "aula-arquivada",
  title: "Instalando um cliente gráfico",
  type: "video",
  durationMinutes: 7,
  group: "Começando",
  isCompleted: true,
  isArchived: true,
});

export const CATALOG_COURSES: ICatalogCourse[] = [
  {
    id: "git",
    title: "Git e versionamento",
    sourceHost: "cursos.exemplo.com",
    isArchived: false,
    isInActiveJourney: true,
    modules: [gitCatalogModule, catalogModule(gitWorkflow)],
  },
  {
    id: "linux",
    title: "Linux na prática",
    sourceHost: "cursos.exemplo.com",
    isArchived: false,
    isInActiveJourney: true,
    modules: [catalogModule(terminal), catalogModule(shellScript)],
  },
  {
    id: "sql",
    title: "SQL essencial",
    sourceHost: "academia.exemplo.org",
    isArchived: false,
    isInActiveJourney: true,
    modules: [catalogModule(sqlBasics), catalogModule(modeling)],
  },
  {
    id: "apis",
    title: "APIs com HTTP",
    sourceHost: "academia.exemplo.org",
    isArchived: false,
    isInActiveJourney: true,
    modules: [catalogModule(httpBasics), catalogModule(restApis)],
  },
  {
    id: "arquitetura",
    title: "Arquitetura de software",
    sourceHost: "cursos.exemplo.com",
    isArchived: false,
    isInActiveJourney: true,
    modules: [catalogModule(architecture)],
  },
];

export const ARCHIVED_COURSES: ICatalogCourse[] = [
  {
    id: "html",
    title: "HTML e CSS para iniciantes",
    sourceHost: "academia.exemplo.org",
    isArchived: true,
    isInActiveJourney: false,
    modules: [
      {
        id: "html-base",
        title: "Estrutura de uma página",
        lessons: [
          {
            id: "html-1",
            title: "Tags essenciais",
            type: "video",
            durationMinutes: 12,
            group: null,
            isCompleted: true,
            isArchived: false,
          },
          {
            id: "html-2",
            title: "Formulários",
            type: "video",
            durationMinutes: 18,
            group: null,
            isCompleted: false,
            isArchived: false,
          },
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Store

const minutesLeft = Math.max(30 - STUDY_MINUTES_TODAY, 0);
const thirtyMinutesToday = {
  label:
    minutesLeft === 0
      ? "Estude 30 min hoje"
      : `Estude 30 min hoje (faltam ${minutesLeft} min)`,
  isMet: minutesLeft === 0,
};

export const REWARDS: IReward[] = [
  {
    name: "Um episódio de anime",
    icon: "tv",
    priceXp: 60,
    locks: [thirtyMinutesToday],
  },
  {
    name: "Uma hora de videogame",
    icon: "gamepad",
    priceXp: 120,
    locks: [thirtyMinutesToday],
  },
  {
    name: "Dormir até mais tarde",
    icon: "bed",
    priceXp: 240,
    locks: [{ label: "Só sábado e domingo", isMet: false }],
  },
  { name: "Pedir delivery", icon: "bag", priceXp: 480, locks: [] },
  { name: "Filme no cinema", icon: "clapperboard", priceXp: 600, locks: [] },
  { name: "Upgrade do PC", icon: "monitor", priceXp: 12000, locks: [] },
];

export const PURCHASES: IPurchase[] = [
  {
    id: "compra-5",
    itemName: "Dia de descanso",
    pricePaidXp: 240,
    purchasedOn: TODAY,
  },
  {
    id: "compra-4",
    itemName: "Filme no cinema",
    pricePaidXp: 600,
    purchasedOn: "2026-12-19",
  },
  {
    id: "compra-3",
    itemName: "Uma hora de videogame",
    pricePaidXp: 120,
    purchasedOn: "2026-12-06",
  },
  {
    id: "compra-2",
    itemName: "Um episódio de anime",
    pricePaidXp: 60,
    purchasedOn: "2026-11-29",
  },
  {
    id: "compra-1",
    itemName: "Um episódio de anime",
    pricePaidXp: 60,
    purchasedOn: "2026-11-22",
  },
];

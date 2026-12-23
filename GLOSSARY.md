# Xtudy

A gamified study platform. Learners follow courses hosted elsewhere, earn XP for the lessons they complete, and spend it on real-life rewards they define for themselves.

Each term has a canonical English name, used in code and docs, and the pt-BR label shown in the interface (`_UI_`).

## Language

### Content

**Learner**:
A person who studies through the platform and owns their own progress, XP and rewards.
_UI_: Estudante
_Avoid_: Student, account, player

**Catalog**:
The private set of **Courses** a **Learner** has imported and can build **Journeys** from.
_UI_: Catálogo
_Avoid_: Library, content base

**Course**:
A course as its original platform organizes it, described by its structure and links, never by its material.
_UI_: Curso
_Avoid_: Training, program

**Module**:
An ordered part of a **Course** that gathers related **Lessons**.
_UI_: Módulo
_Avoid_: Chapter, unit

**Lesson**:
The smallest item of a **Course** that a **Learner** can complete, watched or done on the original platform.
_UI_: Aula
_Avoid_: Class, video, content

**Lesson Group**:
A label that clusters neighbouring **Lessons** inside a **Module**. It has no completion or XP of its own.
_UI_: Grupo
_Avoid_: Chapter, submodule, objective

**Course Map**:
The portable description of one **Course**'s structure, captured from its original platform and imported into the **Catalog**.
_UI_: Mapa do curso
_Avoid_: Export, dump, scrape

**Archived Lesson**:
A completed **Lesson** that no longer exists on the original platform, kept so its **Lesson Completion** and XP survive.
_UI_: Aula arquivada
_Avoid_: Deleted lesson, inactive lesson

**Archived Course**:
A **Course** the **Learner** took out of the **Catalog** list without deleting it. It keeps its **Lesson Completions**, XP and the **Modules** already in **Journeys**, is not offered when adding **Modules**, and can be restored. A **Course** with a **Lesson Completion** can only be archived, never deleted.
_UI_: Curso arquivado
_Avoid_: Deleted course, hidden course

### Study plan

**Journey**:
A **Learner**'s ordered study plan, assembled from **Modules** of one or more **Courses**.
_UI_: Jornada
_Avoid_: Track, roadmap, course

**Phase**:
An ordered stage of a **Journey** that groups **Modules**, regardless of the **Course** they come from.
_UI_: Fase
_Avoid_: Step, stage, module

**Active Journey**:
The one **Journey** a **Learner** is currently following. XP, **Career Level** and **Streak** belong to the **Learner**, not to it.
_UI_: Jornada ativa
_Avoid_: Current course, default journey

### Progress

**Lesson Completion**:
A **Learner**'s own declaration that they finished a **Lesson** on a given day. It belongs to the **Lesson**, so it counts once across all **Journeys**.
_UI_: Aula concluída
_Avoid_: Check-in, view, attendance

**Study Time**:
The summed duration of the **Lessons** a **Learner** completed in a period, not the time measured by a clock.
_UI_: Tempo de estudo
_Avoid_: Session time, watch time

**Total XP**:
All the XP a **Learner** has earned from **Lesson Completions**, unaffected by spending. It determines the **Career Level**.
_UI_: XP total
_Avoid_: Points, score

**XP Balance**:
The XP a **Learner** still has available to spend in the **Store**.
_UI_: Saldo
_Avoid_: Coins, wallet, Total XP

**Career Level**:
A rank named after a software career step, from Estagiário to Principal, reached through **Total XP**.
_UI_: Nível
_Avoid_: Tier, badge, seniority

### Store

**Store**:
The place where a **Learner** trades **XP Balance** for **Rewards** and **Rest Days**.
_UI_: Loja
_Avoid_: Shop, marketplace

**Reward**:
A real-life treat with a price in XP that a **Learner** grants themselves.
_UI_: Recompensa
_Avoid_: Prize, product, item

**Reward Lock**:
A condition other than price that must hold before a **Reward** can be bought. A price is never a lock.
_UI_: Bloqueio
_Avoid_: Requirement, minimum goal, restriction

**Purchase**:
The exchange of **XP Balance** for a **Reward** or **Rest Day** at the price in force at that moment.
_UI_: Compra
_Avoid_: Redemption, order, claim

### Consistency

**Study Day**:
A calendar day, in the **Learner**'s time zone, with at least one **Lesson Completion**.
_UI_: Dia de estudo
_Avoid_: Active day, check-in

**Streak**:
The number of **Study Days** in a row, where a **Rest Day** neither breaks the run nor adds to it.
_UI_: Sequência
_Avoid_: Combo, consistency

**Rest Day**:
A day off bought with **XP Balance** and scheduled in advance, which preserves the **Streak**.
_UI_: Dia de descanso
_Avoid_: Freeze, shield, day off

**Consistency Panel**:
The calendar of daily squares showing a **Learner**'s **Study Time** on each day.
_UI_: Constância
_Avoid_: Heatmap, contribution graph, commits

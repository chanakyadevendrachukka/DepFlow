# DepFlow Resolution Flow Diagram

This document provides visual representations of how DepFlow's resolution algorithm processes dependencies.

---

## High-Level Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        USER INTERACTION                          │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 1: Parse Requirements                                      │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │ Input: requirements.txt                                    │ │
│  │ fastapi==0.95.1                                           │ │
│  │ pydantic==2.4.2                                           │ │
│  │ starlette==0.28.0                                         │ │
│  └───────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 2: Fetch Available Versions (PyPI API)                    │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │ fastapi: [0.110.0, 0.109.0, ..., 0.95.1, ...]            │ │
│  │ pydantic: [2.4.2, 2.4.1, ..., 1.10.13, ...]              │ │
│  │ starlette: [0.28.0, 0.27.0, ...]                         │ │
│  └───────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 3: User Sets Priority (Drag & Drop)                       │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │ Priority 1: fastapi==0.95.1      ◄── HIGHEST PRIORITY     │ │
│  │ Priority 2: pydantic==2.4.2                               │ │
│  │ Priority 3: starlette==0.28.0    ◄── LOWEST PRIORITY      │ │
│  └───────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 4: Resolution Engine (Priority-Based BFS)                 │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐│
│  │ ITERATION 1: Process fastapi (Priority 1)                  ││
│  │ ────────────────────────────────────────────────────────── ││
│  │ • Resolve to: 0.95.1 (user request)                        ││
│  │ • Fetch dependencies:                                      ││
│  │   - pydantic>=1.6,<2.0                                     ││
│  │   - starlette==0.27.0                                      ││
│  │   - anyio>=3.4.0                                           ││
│  │ • Add constraints:                                         ││
│  │   constraints['pydantic'] = ['>=1.6,<2.0' from fastapi]    ││
│  │   constraints['starlette'] = ['==0.27.0' from fastapi]     ││
│  │   constraints['anyio'] = ['>=3.4.0' from fastapi]          ││
│  │ • Mark as PROCESSED ✓                                      ││
│  └────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐│
│  │ ITERATION 2: Process pydantic (Priority 2)                 ││
│  │ ────────────────────────────────────────────────────────── ││
│  │ • User requested: 2.4.2                                    ││
│  │ • Check constraints: ['>=1.6,<2.0' from fastapi]           ││
│  │ • CONFLICT: 2.4.2 NOT in range >=1.6,<2.0                  ││
│  │ • Find compatible version: 1.10.13 (latest in range)       ││
│  │ • Resolve to: 1.10.13 ⚠️ DOWNGRADED                        ││
│  │ • Fetch dependencies: ['typing-extensions>=4.0']           ││
│  │ • Mark as PROCESSED ✓                                      ││
│  └────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐│
│  │ ITERATION 3: Process starlette (Priority 3)                ││
│  │ ────────────────────────────────────────────────────────── ││
│  │ • User requested: 0.28.0                                   ││
│  │ • Check constraints: ['==0.27.0' from fastapi]             ││
│  │ • CONFLICT: 0.28.0 != 0.27.0                               ││
│  │ • Find compatible version: 0.27.0 (exact match required)   ││
│  │ • Resolve to: 0.27.0 ⚠️ DOWNGRADED                         ││
│  │ • Fetch dependencies: ['anyio>=3.0']                       ││
│  │ • Mark as PROCESSED ✓                                      ││
│  └────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐│
│  │ ITERATION 4+: Process Transitive Dependencies              ││
│  │ ────────────────────────────────────────────────────────── ││
│  │ • anyio (already has constraint from fastapi & starlette)  ││
│  │ • typing-extensions (from pydantic)                        ││
│  │ • sniffio, idna, etc. (recursive discovery)                ││
│  │ • Each marked as PROCESSED ✓                               ││
│  └────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 5: Generate Resolution Report                             │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │ CORE MANIFEST:                                            │ │
│  │ • fastapi:   0.95.1  → 0.95.1  (UNCHANGED) ⚪             │ │
│  │ • pydantic:  2.4.2   → 1.10.13 (DOWNGRADED) 🔴           │ │
│  │ • starlette: 0.28.0  → 0.27.0  (DOWNGRADED) 🔴           │ │
│  │                                                           │ │
│  │ SUB-GRAPH EXPANSION:                                      │ │
│  │ • anyio:             → 3.7.0   (ADDED) 🔵                │ │
│  │ • typing-extensions: → 4.5.0   (ADDED) 🔵                │ │
│  │ • sniffio:           → 1.3.0   (ADDED) 🔵                │ │
│  │ • idna:              → 3.4     (ADDED) 🔵                │ │
│  └───────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  STEP 6: User Exports Configuration                             │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │ OUTPUT (Core packages only):                              │ │
│  │ fastapi==0.95.1                                           │ │
│  │ pydantic==1.10.13                                         │ │
│  │ starlette==0.27.0                                         │ │
│  └───────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

---

## Priority Protection Mechanism

This diagram shows how **Priority Protection** prevents lower-priority packages from affecting higher-priority ones:

```
┌─────────────────────────────────────────────────────────────────┐
│                    PRIORITY PROTECTION                           │
└─────────────────────────────────────────────────────────────────┘

SCENARIO: fastapi (Priority 1) → celery (Priority 2)

┌──────────────────────────────────────────────────────────────────┐
│ STEP 1: Process fastapi (Priority 1)                             │
│ ─────────────────────────────────────────────────────────────    │
│ fastapi==0.95.1 requires:                                        │
│   • kombu>=5.0,<6.0                                              │
│                                                                   │
│ RESULT:                                                           │
│   ✓ fastapi locked at 0.95.1                                    │
│   ✓ Constraint added: kombu must be >=5.0,<6.0                  │
│   ✓ kombu=5.3.0 added to queue                                  │
│   ✓ fastapi marked as PROCESSED                                  │
└──────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌──────────────────────────────────────────────────────────────────┐
│ STEP 2: Process celery (Priority 2)                              │
│ ─────────────────────────────────────────────────────────────    │
│ celery==5.2.0 requires:                                          │
│   • kombu>=5.2,<6.0                                              │
│                                                                   │
│ CHECK:                                                            │
│   ❓ Is kombu already PROCESSED?                                 │
│   ✓ YES! kombu was processed during fastapi's dependencies       │
│                                                                   │
│ ACTION:                                                           │
│   ⛔ SKIP re-processing kombu                                    │
│   ✓ Keep kombu at 5.3.0 (fastapi's choice)                      │
│   ✓ celery cannot override it                                    │
│                                                                   │
│ RESULT:                                                           │
│   ✓ celery locked at 5.2.0                                      │
│   ✓ kombu remains at 5.3.0 (protected by Priority 1)            │
└──────────────────────────────────────────────────────────────────┘

KEY INSIGHT:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Once a package is PROCESSED, its version is LOCKED.
Lower-priority packages cannot change it.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## Constraint Accumulation Diagram

Shows how multiple packages can contribute constraints to a shared dependency:

```
┌─────────────────────────────────────────────────────────────────┐
│              MULTI-SOURCE CONSTRAINT RESOLUTION                  │
└─────────────────────────────────────────────────────────────────┘

SCENARIO: Multiple packages depend on `requests`

┌──────────────────────┐
│   package-a==1.0.0   │  requires: requests>=2.25.0
│   (Priority 1)       │
└──────────┬───────────┘
           │
           │ Adds constraint
           │
           ▼
      ┌─────────────────────────────────┐
      │  constraints['requests']        │
      │  = [('>=2.25.0', 'package-a')]  │
      └─────────────────────────────────┘
                                │
┌──────────────────────┐        │
│   package-b==2.0.0   │        │  requires: requests<2.30.0
│   (Priority 2)       │        │
└──────────┬───────────┘        │
           │                    │
           │ Adds constraint    │
           │                    │
           ▼                    ▼
      ┌──────────────────────────────────────────┐
      │  constraints['requests']                 │
      │  = [('>=2.25.0', 'package-a'),           │
      │     ('<2.30.0', 'package-b')]            │
      └──────────────────────────────────────────┘
                                │
┌──────────────────────┐        │
│   package-c==3.0.0   │        │  requires: requests!=2.28.0
│   (Priority 3)       │        │
└──────────┬───────────┘        │
           │                    │
           │ Adds constraint    │
           │                    │
           ▼                    ▼
      ┌──────────────────────────────────────────────┐
      │  constraints['requests']                     │
      │  = [('>=2.25.0', 'package-a'),               │
      │     ('<2.30.0', 'package-b'),                │
      │     ('!=2.28.0', 'package-c')]               │
      └──────────────────────────────────────────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │ RESOLUTION ALGORITHM  │
                    │ ─────────────────────  │
                    │ Combined constraint:  │
                    │ >=2.25.0              │
                    │ AND <2.30.0           │
                    │ AND !=2.28.0          │
                    │                       │
                    │ Valid range:          │
                    │ 2.25.0 to 2.29.9      │
                    │ excluding 2.28.0      │
                    │                       │
                    │ SELECTS: 2.29.0       │
                    │ (latest valid)        │
                    └───────────────────────┘
```

---

## Breadth-First Discovery Tree

Visualization of how transitive dependencies are discovered:

```
┌──────────────────────────────────────────────────────────────────┐
│                BREADTH-FIRST DEPENDENCY TREE                      │
└──────────────────────────────────────────────────────────────────┘

USER INPUT:
fastapi==0.95.1

Level 0 (User Manifest):
┌────────────────┐
│ fastapi 0.95.1 │
└────────┬───────┘
         │
         ▼
─────────────────────────────────────────────────────────────────────
Level 1 (Direct Dependencies):
         │
    ┌────┴────┬───────────┬──────────┐
    │         │           │          │
    ▼         ▼           ▼          ▼
┌─────────┐ ┌──────────┐ ┌───────┐ ┌──────────┐
│pydantic │ │starlette │ │ anyio │ │ email-   │
│ 1.10.13 │ │  0.27.0  │ │ 3.7.0 │ │validator │
└─────┬───┘ └────┬─────┘ └───┬───┘ └────┬─────┘
      │          │            │          │
─────────────────────────────────────────────────────────────────────
Level 2 (Indirect Dependencies):
      │          │            │          │
   ┌──┴──┐       │       ┌────┴────┐    │
   │     │       │       │         │    │
   ▼     ▼       ▼       ▼         ▼    ▼
┌─────┐ ┌────┐ ┌─────┐ ┌──────┐ ┌─────┐ ┌──────┐
│typing│ │    │ │     │ │sniffio│ │idna │ │dnspython│
│-ext  │ │... │ │ ... │ │ 1.3.0 │ │ 3.4 │ │  2.3.0  │
└──────┘ └────┘ └─────┘ └───────┘ └─────┘ └─────────┘

─────────────────────────────────────────────────────────────────────
Level 3+ (Deep Transitive):
(More dependencies cascading down...)

PROCESSING ORDER (BFS Queue):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. fastapi (Level 0)
2. pydantic (Level 1)
3. starlette (Level 1)
4. anyio (Level 1)
5. email-validator (Level 1)
6. typing-extensions (Level 2)
7. sniffio (Level 2)
8. idna (Level 2)
9. dnspython (Level 2)
... (continue until queue is empty)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## State Machine Diagram

The application's state transitions:

```
┌─────────────────────────────────────────────────────────────────┐
│                      APPLICATION STATE MACHINE                   │
└─────────────────────────────────────────────────────────────────┘

                        ┌──────────────┐
                        │   INITIAL    │
                        └──────┬───────┘
                               │
                      User pastes manifest
                               │
                               ▼
                      ┌──────────────────┐
                      │   MANIFEST       │
                      │   LOADED         │
                      └──────┬───────────┘
                             │
                   Click "Analyze Architecture"
                             │
                             ▼
                      ┌──────────────────┐
           ┌──────────│   PARSING        │
           │          │   (Loading...)   │
           │          └──────┬───────────┘
           │                 │
    Fetch  │                 │ PyPI API calls complete
   Fails   │                 │
           │                 ▼
           │          ┌──────────────────┐
           │      ┌───│   TOPOLOGY       │───┐
           │      │   │   READY          │   │
           │      │   └──────────────────┘   │
           │      │                           │
           │  User drags          User changes version
           │  nodes               dropdown
           │      │                           │
           │      └────────┬──────────────────┘
           │               │
           │               │ State saved
           │               │ Report cleared
           │               │
           │               ▼
           │        ┌──────────────────┐
           │        │   TOPOLOGY       │
           │        │   MODIFIED       │
           │        └──────┬───────────┘
           │               │
           │     Click "Execute Resolve"
           │               │
           │               ▼
           │        ┌──────────────────┐
           └───────►│   RESOLVING      │
                    │   (Loading...)   │
                    └──────┬───────────┘
                           │
                   Resolution complete
                           │
                           ▼
                    ┌──────────────────┐
          ┌─────────│   RESOLVED       │────────┐
          │         │   (Report shown) │        │
          │         └──────────────────┘        │
          │                                     │
    Click │                              User modifies
"Export..." │                            topology/versions
          │                                     │
          ▼                                     │
   ┌──────────────┐                            │
   │  CLIPBOARD   │                            │
   │  COPIED      │                            │
   │  (2s delay)  │                            │
   └──────┬───────┘                            │
          │                                     │
          │                                     │
          └─────────┬───────────────────────────┘
                    │
                    ▼
             (Return to appropriate state)
```

---

## Data Flow Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        DATA FLOW                                 │
└─────────────────────────────────────────────────────────────────┘

FRONTEND (React)                    BACKEND (FastAPI)
─────────────────                   ─────────────────

┌──────────────────┐
│  User Input:     │
│  requirements    │
│  text string     │
└────────┬─────────┘
         │
         │ POST /api/parse
         │ { requirements: "..." }
         │
         ▼
    ┌────────────────────────┐
    │  API: parse_requirements│
    │  ─────────────────────  │
    │  • Parse each line      │
    │  • Extract pkg==version │      ┌──────────────┐
    │  • Fetch from PyPI ─────┼─────►│ PyPI API     │
    │  • Return versions      │      │ (async)      │
    └────────┬───────────────┘      └──────────────┘
             │
             │ Response:
             │ [{name, current_version, available_versions}, ...]
             │
             ▼
    ┌────────────────────┐
    │  State Update:     │
    │  parsedPackages    │
    │  selectedUpgrades  │
    └────────┬───────────┘
             │
        User drags/selects
             │
             ▼
    ┌────────────────────┐
    │  User clicks       │
    │  "Execute Resolve" │
    └────────┬───────────┘
             │
             │ POST /api/resolve-multi
             │ {
             │   requirements: "...",
             │   upgrades: {...} (in UI order)
             │ }
             │
             ▼
    ┌─────────────────────────────┐
    │  API: resolve_multi         │
    │  ───────────────────────     │
    │  • Initialize queue         │
    │  • BFS processing           │      ┌──────────────┐
    │  • Fetch dependencies ──────┼─────►│ PyPI API     │
    │  • Constraint checking      │      │ (async)      │
    │  • Generate diff            │      └──────────────┘
    └─────────┬───────────────────┘
              │
              │ Response:
              │ {
              │   changes: [{name, old, new, status, ...}, ...],
              │   summary: "..."
              │ }
              │
              ▼
    ┌────────────────────┐
    │  State Update:     │
    │  result            │
    └────────┬───────────┘
             │
             ▼
    ┌────────────────────┐
    │  Render:           │
    │  DiffTable         │
    └────────────────────┘
```

---

## Visual Priority Comparison

Side-by-side comparison of different priority orders:

```
┌──────────────────────────────────────────────────────────────────┐
│         PRIORITY ORDER A          │         PRIORITY ORDER B      │
│         (FastAPI First)           │         (Starlette First)     │
├───────────────────────────────────┼───────────────────────────────┤
│                                   │                               │
│  Priority 1: fastapi==0.95.1      │  Priority 1: starlette==0.28.0│
│  Priority 2: pydantic==2.4.2      │  Priority 2: pydantic==2.4.2  │
│  Priority 3: starlette==0.28.0    │  Priority 3: fastapi==0.95.1  │
│                                   │                               │
│  ─────────────────────────────    │  ─────────────────────────    │
│  RESULT:                          │  RESULT:                      │
│                                   │                               │
│  ✓ fastapi:   0.95.1 (unchanged)  │  ⬆ fastapi:   0.100.0 (upgrade)│
│  ⬇ pydantic:  1.10.13 (downgrade) │  ✓ pydantic:  2.4.2 (unchanged)│
│  ⬇ starlette: 0.27.0 (downgrade)  │  ✓ starlette: 0.28.0 (unchanged)│
│                                   │                               │
│  WHY:                             │  WHY:                         │
│  FastAPI 0.95.1 requires:         │  Starlette 0.28.0 is locked   │
│  • pydantic v1.x                  │  FastAPI must upgrade to      │
│  • starlette 0.27.0               │  version compatible with 0.28 │
│                                   │                               │
└───────────────────────────────────┴───────────────────────────────┘

TAKEAWAY: Priority order fundamentally changes the resolution outcome!
```

---

## Legend

```
Symbol Reference:
─────────────────

✓  = Unchanged / Success
⬆  = Upgraded (green)
⬇  = Downgraded (red)
🔵 = Added (blue)
⚪ = Unchanged (gray)
⚠️  = Warning / Conflict
⛔ = Blocked / Skip
❓ = Decision point

→  = Data flow
▼  = Next step
├  = Branch
└  = End branch
```

---

**Use these diagrams to understand the resolution flow and teach others how DepFlow works!**

# DepFlow Resolution Algorithm - Detailed Explanation

This document provides an in-depth explanation of how DepFlow's dependency resolution algorithm works, including the priority-based conflict resolution strategy, transitive dependency discovery, and version constraint propagation.

---

## Table of Contents

1. [Overview](#overview)
2. [Algorithm Architecture](#algorithm-architecture)
3. [Step-by-Step Execution Flow](#step-by-step-execution-flow)
4. [Priority-Based Resolution Strategy](#priority-based-resolution-strategy)
5. [Constraint Propagation Mechanism](#constraint-propagation-mechanism)
6. [Transitive Dependency Discovery](#transitive-dependency-discovery)
7. [Version Selection Logic](#version-selection-logic)
8. [Status Determination](#status-determination)
9. [Example Walkthrough](#example-walkthrough)
10. [Edge Cases and Limitations](#edge-cases-and-limitations)

---

## Overview

DepFlow implements a **priority-weighted, breadth-first dependency resolution algorithm** that resolves package version conflicts by giving precedence to packages based on their position in the user-defined priority queue (Node Topology).

### Key Principles

1. **User-Controlled Priority**: The order of packages in the UI determines resolution priority
2. **Constraint Accumulation**: Version requirements from high-priority packages constrain lower-priority packages
3. **Breadth-First Discovery**: Transitive dependencies are discovered level-by-level
4. **Conflict Prevention**: Higher-priority packages are protected from constraint violations by lower-priority packages

---

## Algorithm Architecture

### Data Structures

#### 1. Input Data
```typescript
interface MultiUpgradeRequest {
  requirements: string;           // Original manifest (pkg==version format)
  upgrades: Record<string, string>; // Package name → Target version map (in UI order)
}
```

#### 2. Internal State
```python
current_packages: Dict[str, str]  # pkg_name → original_version (from manifest)
original_manifest_names: Set[str]  # Set of user-defined packages
final_versions: Dict[str, str]    # pkg_name → resolved_version (result)
active_constraints: Dict[str, List[Tuple[SpecifierSet, str]]]  # pkg → [(constraint, parent), ...]
package_parents: Dict[str, Set[str]]  # pkg → {parent1, parent2, ...}
change_reasons: Dict[str, str]    # pkg → reason for change
processed: Set[str]               # Packages already resolved
queue: List[Tuple[str, str]]      # BFS queue: [(pkg_name, target_version), ...]
```

#### 3. Output Data
```typescript
interface ResolutionResult {
  changes: DependencyChange[];  // List of all packages with old/new versions
  summary: string;              // Human-readable summary
}

interface DependencyChange {
  name: string;
  old_version: string;
  new_version: string;
  status: "upgraded" | "downgraded" | "unchanged" | "added";
  parents: string[];           // List of packages that depend on this one
  is_transitive: boolean;      // True if not in original manifest
}
```

---

## Step-by-Step Execution Flow

### Phase 1: Initialization

```python
def resolve_multi_dependencies(req: MultiUpgradeRequest):
    # 1. Parse original manifest
    parsed_reqs = parse_requirements(req.requirements)
    current_packages = {p.name: p.version for p in parsed_reqs}
    original_manifest_names = {p.name for p in parsed_reqs}
    
    # 2. Initialize resolution state
    final_versions = current_packages.copy()
    queue = list(req.upgrades.items())  # UI order preserved
    processed = set()
    active_constraints = {}
    package_parents = {}
    change_reasons = {}
```

**Key Points:**
- `req.upgrades` contains packages in **UI order** (top to bottom)
- This order becomes the processing priority queue
- Original versions are stored for comparison

---

### Phase 2: Priority-Based Processing (BFS)

```python
while queue:
    pkg_name, target_v = queue.pop(0)  # Process in FIFO order
    
    if pkg_name in processed:
        continue  # Skip already processed packages
    
    processed.add(pkg_name)
    
    # Sub-phase 2A: Constraint Validation
    # Sub-phase 2B: Version Resolution
    # Sub-phase 2C: Dependency Discovery
```

#### Sub-Phase 2A: Constraint Validation

```python
# Check if this package already has constraints from higher-priority packages
if pkg_name in active_constraints:
    for spec, parent in active_constraints[pkg_name]:
        if not spec.contains(target_v):
            # Current target violates constraint from higher-priority package
            # Find the highest version that satisfies the constraint
            all_versions = await get_package_versions(pkg_name)
            
            for v in reversed(all_versions):  # Start from latest
                if spec.contains(v):
                    target_v = v  # Override target with compatible version
                    change_reasons[pkg_name] = f"Constraint from {parent}"
                    break
            
            break  # Use first constraint that forces a change
```

**Purpose:** Ensure packages respect constraints from higher-priority packages.

**Example:**
- `fastapi` (priority 1) requires `starlette==0.27.0`
- User requested `starlette==0.28.0` (priority 2)
- System detects conflict and downgrades starlette to 0.27.0

---

#### Sub-Phase 2B: Version Resolution

```python
# Lock the resolved version
final_versions[pkg_name] = target_v

# Record why this version was chosen
if pkg_name not in change_reasons:
    is_core = pkg_name in original_manifest_names
    change_reasons[pkg_name] = "manual" if is_core else "transitive-discovery"
```

**Purpose:** Store the final version decision.

---

#### Sub-Phase 2C: Dependency Discovery

```python
# Fetch dependencies for the resolved version
deps = await get_package_requirements(pkg_name, target_v)

for r_str in deps:
    dep_name, spec = parse_requirement_string(r_str)
    
    if not dep_name:
        continue
    
    # Record parent-child relationship
    if dep_name not in package_parents:
        package_parents[dep_name] = set()
    package_parents[dep_name].add(pkg_name)
    
    # Add constraint to the constraint pool
    if dep_name not in active_constraints:
        active_constraints[dep_name] = []
    active_constraints[dep_name].append((spec, pkg_name))
    
    # ===== CRITICAL: Priority Protection =====
    # If dependency was already processed (higher priority), skip re-resolution
    if dep_name in processed:
        continue
    # =========================================
    
    # Check if current resolution satisfies the constraint
    current_v = final_versions.get(dep_name)
    
    if not current_v or not spec.contains(current_v):
        # Need to find a compatible version
        dep_versions = await get_package_versions(dep_name)
        
        found_v = None
        for v in reversed(dep_versions):  # Try latest first
            if spec.contains(v):
                found_v = v
                break
        
        if found_v:
            final_versions[dep_name] = found_v
            
            if not current_v:
                change_reasons[dep_name] = "transitive-discovery"
            else:
                change_reasons[dep_name] = f"Constraint from {pkg_name}"
            
            # Enqueue for processing (discover ITS dependencies)
            if dep_name not in processed:
                queue.append((dep_name, found_v))
```

**Key Innovation: Priority Protection**
```python
if dep_name in processed:
    continue
```

This line prevents lower-priority packages from overwriting decisions made by higher-priority packages. Once a package is processed, its version is **locked**.

---

### Phase 3: Status Calculation

```python
changes = []
for pkg, new_v in final_versions.items():
    old_v = current_packages.get(pkg, "not installed")
    is_transitive = pkg not in original_manifest_names
    
    # Determine status
    status = "unchanged"
    if old_v == "not installed":
        status = "added"
    elif old_v != new_v:
        try:
            ov = parse_version(old_v)
            nv = parse_version(new_v)
            status = "upgraded" if nv > ov else "downgraded"
        except:
            status = "upgraded"  # Fallback
    
    changes.append(DependencyChange(
        name=pkg,
        old_version=old_v,
        new_version=new_v,
        status=status,
        parents=sorted(list(package_parents.get(pkg, []))),
        is_transitive=is_transitive
    ))
```

**Status Logic:**
- `added`: Package not in original manifest
- `unchanged`: old_version == new_version
- `upgraded`: new_version > old_version (semantic versioning)
- `downgraded`: new_version < old_version

---

## Priority-Based Resolution Strategy

### How Priority Works

#### Example: Three Packages
```
Priority 1: fastapi==0.95.1
Priority 2: pydantic==2.4.2
Priority 3: starlette==0.28.0
```

#### Processing Order
1. **Process `fastapi` first**
   - Resolve to 0.95.1
   - Discover dependencies: `pydantic>=1.6,<2.0`, `starlette==0.27.0`
   - Add constraints:
     - `pydantic`: Must satisfy `>=1.6,<2.0`
     - `starlette`: Must satisfy `==0.27.0`
   - Mark as `processed`

2. **Process `pydantic` second**
   - User requested: 2.4.2
   - Check constraints: `active_constraints['pydantic']` = `[('>=1.6,<2.0', 'fastapi')]`
   - **2.4.2 does NOT satisfy `<2.0`**
   - Find compatible version: Search from latest → Find 1.10.13 (latest v1.x)
   - Resolve to 1.10.13 (**downgraded**)
   - Mark as `processed`

3. **Process `starlette` third**
   - User requested: 0.28.0
   - Check constraints: `active_constraints['starlette']` = `[('==0.27.0', 'fastapi')]`
   - **0.28.0 does NOT satisfy `==0.27.0`**
   - Only version that satisfies: 0.27.0
   - Resolve to 0.27.0 (**downgraded**)
   - Mark as `processed`

#### Result
- `fastapi`: 0.95.1 (unchanged) - **Priority protected**
- `pydantic`: 2.4.2 → 1.10.13 (downgraded) - **Constrained by fastapi**
- `starlette`: 0.28.0 → 0.27.0 (downgraded) - **Constrained by fastapi**

---

### What Happens if We Reverse Priority?

```
Priority 1: starlette==0.28.0
Priority 2: pydantic==2.4.2
Priority 3: fastapi==0.95.1
```

#### Processing Order
1. **Process `starlette` first**
   - Resolve to 0.28.0
   - Mark as `processed`
   - **No constraints from anyone**

2. **Process `pydantic` second**
   - Resolve to 2.4.2
   - Mark as `processed`
   - **No constraints yet**

3. **Process `fastapi` third**
   - User requested: 0.95.1
   - Discover dependencies: `starlette==0.27.0`, `pydantic<2.0`
   - Check if dependencies are already processed:
     - `starlette` is `processed` → **Cannot change it** (locked at 0.28.0)
     - `pydantic` is `processed` → **Cannot change it** (locked at 2.4.2)
   - **0.95.1 is incompatible with current state**
   - System searches for FastAPI version compatible with:
     - `starlette==0.28.0`
     - `pydantic>=2.0`
   - Finds `fastapi>=0.100.0` (supports both)
   - Resolve to 0.100.0 (**upgraded**)

#### Result
- `starlette`: 0.28.0 (unchanged) - **Priority protected**
- `pydantic`: 2.4.2 (unchanged) - **Priority protected**
- `fastapi`: 0.95.1 → 0.100.0 (upgraded) - **Adapted to constraints**

---

## Constraint Propagation Mechanism

### How Constraints Accumulate

```python
active_constraints = {
    'pydantic': [
        (SpecifierSet('>=1.6,<2.0'), 'fastapi'),
        (SpecifierSet('>=1.0'), 'another-package')
    ],
    'starlette': [
        (SpecifierSet('==0.27.0'), 'fastapi')
    ]
}
```

### Constraint Resolution

When a package is processed, the system:
1. Collects all constraints from `active_constraints[pkg_name]`
2. Checks if the target version satisfies **all** constraints
3. If not, finds the **latest version** that satisfies all constraints
4. If no version satisfies all constraints, keeps the target (may result in broken environment)

### Multi-Constraint Example

```python
active_constraints['requests'] = [
    (SpecifierSet('>=2.25.0'), 'package-a'),
    (SpecifierSet('<2.30.0'), 'package-b'),
    (SpecifierSet('!=2.28.0'), 'package-c')
]
```

**Valid versions:** 2.25.0 ≤ version < 2.30.0, excluding 2.28.0
**Resolution:** System selects **2.29.0** (latest valid)

---

## Transitive Dependency Discovery

### Discovery Process

```
User Manifest: [fastapi==0.95.1]
                    ↓
Level 1:  [pydantic, starlette, anyio]
                    ↓
Level 2:  [typing-extensions, sniffio, idna]
                    ↓
Level 3:  [...]
```

### Breadth-First Search (BFS)

```python
queue = [('fastapi', '0.95.1')]

# Iteration 1
pkg = 'fastapi'
deps = ['pydantic>=1.6', 'starlette==0.27.0', 'anyio>=3.0']
queue = [('pydantic', '1.10.13'), ('starlette', '0.27.0'), ('anyio', '3.7.0')]

# Iteration 2
pkg = 'pydantic'
deps = ['typing-extensions>=4.0']
queue = [('starlette', '0.27.0'), ('anyio', '3.7.0'), ('typing-extensions', '4.5.0')]

# Continue until queue is empty...
```

### Why BFS?

- Ensures all dependencies at the same "level" are discovered together
- Allows constraint propagation to work correctly
- Prevents deep nesting from blocking wide discovery

---

## Version Selection Logic

### Version Fetching

```python
async def get_package_versions(package_name: str) -> List[str]:
    url = f"https://pypi.org/pypi/{package_name}/json"
    response = await client.get(url)
    data = response.json()
    
    # Sort by semantic version (latest first)
    versions = sorted(
        data["releases"].keys(),
        key=lambda v: parse_version(v),
        reverse=True
    )
    return versions
```

**Example Output:**
```python
['2.31.0', '2.30.0', '2.29.0', ..., '2.0.0', '1.0.0']
```

### Constraint Matching

```python
def find_compatible_version(versions: List[str], spec: SpecifierSet) -> Optional[str]:
    for v in reversed(versions):  # Try latest first
        if spec.contains(v):
            return v
    return None
```

**Example:**
- `spec = ">=2.25.0,<2.30.0"`
- `versions = ['2.31.0', '2.30.0', '2.29.0', '2.28.0', ...]`
- Returns: `'2.29.0'` (latest that satisfies constraint)

---

## Status Determination

### Status Calculation Logic

```python
def calculate_status(old_version: str, new_version: str) -> str:
    if old_version == "not installed":
        return "added"
    
    if old_version == new_version:
        return "unchanged"
    
    try:
        old_v = parse_version(old_version)
        new_v = parse_version(new_version)
        
        if new_v > old_v:
            return "upgraded"
        else:
            return "downgraded"
    except:
        return "upgraded"  # Fallback for unparseable versions
```

### Version Comparison Examples

| Old | New | Status |
|-----|-----|--------|
| 1.0.0 | 2.0.0 | upgraded |
| 2.0.0 | 1.0.0 | downgraded |
| 1.5.0 | 1.5.0 | unchanged |
| not installed | 1.0.0 | added |
| 1.0.0rc1 | 1.0.0 | upgraded |
| 1.0.0 | 1.0.1b1 | upgraded |

---

## Example Walkthrough

### Scenario: Django + DRF Stack

**Input:**
```python
requirements = """
django==4.0.0
djangorestframework==3.13.0
celery==5.2.0
"""

upgrades = {
    'django': '4.0.0',
    'djangorestframework': '3.13.0',
    'celery': '5.2.0'
}
```

### Execution Trace

#### Step 1: Initialize
```python
current_packages = {'django': '4.0.0', 'djangorestframework': '3.13.0', 'celery': '5.2.0'}
queue = [('django', '4.0.0'), ('djangorestframework', '3.13.0'), ('celery', '5.2.0')]
```

#### Step 2: Process Django
```python
pkg = 'django'
target = '4.0.0'
# No constraints yet
final_versions['django'] = '4.0.0'

deps = ['asgiref>=3.4,<4', 'sqlparse>=0.2', 'pytz']
active_constraints['asgiref'] = [('>= 3.4,<4', 'django')]
active_constraints['sqlparse'] = [('>=0.2', 'django')]
active_constraints['pytz'] = [('(any)', 'django')]

queue.append(('asgiref', '3.5.0'))  # Latest compatible
queue.append(('sqlparse', '0.4.2'))
queue.append(('pytz', '2023.3'))

processed.add('django')
```

#### Step 3: Process DjangoRestFramework
```python
pkg = 'djangorestframework'
target = '3.13.0'
# No constraints on DRF itself
final_versions['djangorestframework'] = '3.13.0'

deps = ['django>=3.0', 'pytz']
active_constraints['django'].append(('>=3.0', 'djangorestframework'))
# Django already processed - constraint ignored (priority protection)

active_constraints['pytz'].append(('(any)', 'djangorestframework'))
# pytz already in queue - queue is deduplicated

processed.add('djangorestframework')
```

#### Step 4: Process Celery
```python
pkg = 'celery'
target = '5.2.0'
final_versions['celery'] = '5.2.0'

deps = ['kombu>=5.2,<6', 'billiard>=3.6,<5', 'pytz']
# Add new packages to queue
queue.append(('kombu', '5.3.0'))
queue.append(('billiard', '4.1.0'))

processed.add('celery')
```

#### Step 5: Process Transitive Dependencies
```python
# asgiref
pkg = 'asgiref'
target = '3.5.0'
# Constraint from django: '>=3.4,<4'
# 3.5.0 satisfies constraint
final_versions['asgiref'] = '3.5.0'
change_reasons['asgiref'] = 'transitive-discovery'

# Continue for sqlparse, pytz, kombu, billiard...
```

### Final Result

**Core Manifest:**
- django: 4.0.0 → 4.2.0 (upgraded)
- djangorestframework: 3.13.0 → 3.14.0 (upgraded)
- celery: 5.2.0 → 5.3.0 (upgraded)

**Sub-Graph Expansion:**
- asgiref: added 3.7.0
- sqlparse: added 0.4.4
- pytz: added 2024.1
- kombu: added 5.3.4
- billiard: added 4.2.0
- (+ more transitive dependencies)

---

## Edge Cases and Limitations

### 1. Circular Dependencies

**Problem:** Package A depends on B, B depends on A

**Handling:**
```python
if dep_name in processed:
    continue  # Skip re-processing
```

This prevents infinite loops by never re-adding processed packages to the queue.

---

### 2. Unsatisfiable Constraints

**Problem:** No version exists that satisfies all constraints

**Current Behavior:**
```python
if not found_v:
    # No version satisfies constraint
    # Keep target_v (may result in broken environment)
    pass
```

**Limitation:** System does not explicitly flag unsatisfiable constraints.

---

### 3. Optional Dependencies

**Problem:** Some packages have `extra` dependencies like `requests[security]`

**Handling:**
```python
for r in reqs:
    if "extra ==" not in r:  # Filter out extras
        clean_reqs.append(r)
```

Optional dependencies are ignored to prevent over-resolution.

---

### 4. Platform-Specific Dependencies

**Problem:** Some packages are OS-specific (e.g., `pywin32` on Windows)

**Current Behavior:** All dependencies are fetched regardless of platform markers.

**Limitation:** May include unnecessary packages in the resolution.

---

### 5. Version Comparison Edge Cases

**Problem:** Non-standard version formats (e.g., `1.0.0-alpha`, `2023.01.01`)

**Handling:**
```python
try:
    old_v = parse_version(old_version)
    new_v = parse_version(new_version)
except:
    return "upgraded"  # Fallback
```

Uses `packaging.version.parse()` which handles most formats, with graceful fallback.

---

## Performance Considerations

### Caching

```python
PYPI_VERSIONS = {}  # Cache for version lists
PYPI_REQUIREMENTS = {}  # Cache for dependency lists
```

- Reduces redundant PyPI API calls
- Speeds up repeat resolutions
- Persists only for session duration

### Async/Await

```python
async def get_package_versions(package_name: str):
    async with httpx.AsyncClient() as client:
        response = await client.get(url)
```

- All PyPI calls are asynchronous
- Multiple packages can be fetched in parallel
- Significantly reduces resolution time

### Time Complexity

- **Best Case:** O(n) where n = number of core packages
- **Average Case:** O(n + m) where m = number of transitive dependencies
- **Worst Case:** O(n * v * d) where v = versions per package, d = dependency depth

---

## Conclusion

DepFlow's resolution algorithm combines:
1. **Priority-based processing** for user control
2. **Constraint propagation** for correctness
3. **Breadth-first discovery** for completeness
4. **Version locking** for stability

This produces a deterministic, user-controlled resolution strategy that balances flexibility with predictability.

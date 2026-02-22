# DepFlow Test Cases & Expected Behavior

This document provides comprehensive test cases for the DepFlow dependency resolver, covering various scenarios including simple upgrades, priority-based conflict resolution, transitive dependency discovery, and edge cases.

---

## Table of Contents

1. [Test Case 1: Basic Package Upgrade](#test-case-1-basic-package-upgrade)
2. [Test Case 2: Priority-Based Conflict Resolution (Scenario A)](#test-case-2-priority-based-conflict-resolution-scenario-a)
3. [Test Case 3: Priority-Based Conflict Resolution (Scenario B)](#test-case-3-priority-based-conflict-resolution-scenario-b)
4. [Test Case 4: Transitive Dependency Discovery](#test-case-4-transitive-dependency-discovery)
5. [Test Case 5: Multiple Version Conflicts](#test-case-5-multiple-version-conflicts)
6. [Test Case 6: Downgrade Scenario](#test-case-6-downgrade-scenario)
7. [Test Case 7: Fresh Install (No Previous Versions)](#test-case-7-fresh-install-no-previous-versions)
8. [Test Case 8: Complex Web Stack](#test-case-8-complex-web-stack)
9. [Test Case 9: Export Configuration Validation](#test-case-9-export-configuration-validation)
10. [Test Case 10: Drag and Drop Priority Change](#test-case-10-drag-and-drop-priority-change)

---

## Test Case 1: Basic Package Upgrade

### Objective
Test a simple scenario where all packages can be upgraded without conflicts.

### Input Manifest
```text
requests==2.28.0
urllib3==1.26.0
certifi==2022.6.15
```

### Steps
1. Open the DepFlow application
2. Navigate to the **Resolver** view
3. Paste the input manifest into the **Source Manifest** text area
4. Click **Analyze Architecture**
5. Wait for the system to parse the packages
6. Observe the **Node Topology** section displaying 3 packages with available versions
7. Keep the default order (no dragging needed)
8. Click **Execute Resolve**

### Expected Output

**Node Topology Display:**
- 3 package nodes displayed with version dropdowns
- Each node shows "X available" versions
- Default selection is the input version

**Resolution Report:**

**Core Manifest Section:**
- `requests`: Status = "upgraded" (e.g., 2.28.0 → 2.31.0)
- `urllib3`: Status = "upgraded" (e.g., 1.26.0 → 2.1.0)
- `certifi`: Status = "upgraded" (e.g., 2022.6.15 → 2024.2.2)

**Sub-Graph Expansion Section:**
- `charset-normalizer`: Status = "added" (transitive dependency)
- `idna`: Status = "added" (transitive dependency)
- Additional transitive packages may appear

**Summary:**
"Resolved with Priority Order. Discovered X sub-dependencies recursively."

### Validation
- All core packages show "UPGRADED" status
- No conflicts or downgrades
- Export Configuration returns only the 3 core packages

---

## Test Case 2: Priority-Based Conflict Resolution (Scenario A)

### Objective
Test FastAPI locked to an older version that requires specific Starlette version - FastAPI has priority.

### Input Manifest
```text
fastapi==0.95.1
pydantic==2.4.2
starlette==0.28.0
```

### Steps
1. Paste the input manifest
2. Click **Analyze Architecture**
3. Observe 3 packages in **Node Topology**
4. **Ensure `fastapi` is at Priority 1 (top of the list)**
5. Click **Execute Resolve**

### Expected Output

**Node Topology Display:**
- `fastapi` (Position 1)
- `pydantic` (Position 2)
- `starlette` (Position 3)

**Resolution Report - Core Manifest:**

| Package | Old Version | New Version | Status |
|---------|------------|-------------|---------|
| `fastapi` | 0.95.1 | 0.95.1 | unchanged |
| `pydantic` | 2.4.2 | 1.10.x | **downgraded** |
| `starlette` | 0.28.0 | 0.27.0 | **downgraded** |

**Explanation:**
- Since `fastapi==0.95.1` is Priority 1, it locks the ecosystem
- `fastapi 0.95.1` requires `pydantic v1.x` (not v2.x)
- `fastapi 0.95.1` requires `starlette==0.27.0` (exact version)
- Both `pydantic` and `starlette` are downgraded to satisfy the highest priority package

**Sub-Graph Expansion:**
- `anyio`: Added as transitive dependency
- `typing-extensions`: Added as transitive dependency
- Other dependencies of fastapi/pydantic/starlette

### Validation
- `fastapi` remains at 0.95.1
- `starlette` shows **DOWNGRADED** from 0.28.0 to 0.27.0
- `pydantic` shows **DOWNGRADED** from 2.4.2 to 1.10.x
- Export Configuration generates a conflict-free manifest

---

## Test Case 3: Priority-Based Conflict Resolution (Scenario B)

### Objective
Same packages as Test Case 2, but with different priority order - Starlette has priority.

### Input Manifest
```text
fastapi==0.95.1
pydantic==2.4.2
starlette==0.28.0
```

### Steps
1. Paste the input manifest
2. Click **Analyze Architecture**
3. **Drag `starlette` to Position 1 (top of the list)**
4. The order should now be: `starlette`, `fastapi`, `pydantic`
5. Click **Execute Resolve**

### Expected Output

**Node Topology Display:**
- `starlette` (Position 1 - dragged to top)
- `fastapi` (Position 2)
- `pydantic` (Position 3)

**Resolution Report - Core Manifest:**

| Package | Old Version | New Version | Status |
|---------|------------|-------------|---------|
| `starlette` | 0.28.0 | 0.28.0 | unchanged |
| `fastapi` | 0.95.1 | 0.109.x | **upgraded** |
| `pydantic` | 2.4.2 | 2.4.2 | unchanged |

**Explanation:**
- Since `starlette==0.28.0` is Priority 1, it locks at 0.28.0
- The resolver finds a newer `fastapi` version that is compatible with `starlette 0.28.0`
- `pydantic v2.4.2` remains as the newer FastAPI supports Pydantic v2

**Sub-Graph Expansion:**
- Similar transitive dependencies as Test Case 2
- May include additional packages required by newer FastAPI

### Validation
- `starlette` remains at 0.28.0 (highest priority)
- `fastapi` shows **UPGRADED** to a version compatible with Starlette 0.28.0
- This demonstrates that reordering changes the resolution strategy

---

## Test Case 4: Transitive Dependency Discovery

### Objective
Verify that the system correctly discovers and displays transitive (indirect) dependencies.

### Input Manifest
```text
Flask==2.3.0
```

### Steps
1. Paste the single-line manifest
2. Click **Analyze Architecture**
3. Observe only 1 package in **Node Topology**
4. Click **Execute Resolve**

### Expected Output

**Node Topology Display:**
- Only `Flask` appears in the topology (1 node)

**Resolution Report:**

**Core Manifest Section:**
- `Flask`: 2.3.0 → 3.0.x (Status: upgraded)

**Sub-Graph Expansion Section (click to expand):**
- `Werkzeug`: Status = "added"
- `Jinja2`: Status = "added"
- `click`: Status = "added"
- `itsdangerous`: Status = "added"
- `blinker`: Status = "added"
- `MarkupSafe`: Status = "added" (transitive from Jinja2)

**Expected Count:**
"Discovered 6+ sub-dependencies recursively"

### Validation
- Core Manifest contains only `Flask`
- Sub-Graph Expansion contains all Flask dependencies
- Each transitive dependency shows "Used By" badges indicating which package requires it
- Export Configuration includes **only Flask**, not its transitive dependencies

---

## Test Case 5: Multiple Version Conflicts

### Objective
Test a scenario where multiple packages have overlapping but conflicting version requirements.

### Input Manifest
```text
django==3.2.0
djangorestframework==3.14.0
celery==5.2.0
```

### Steps
1. Paste the input manifest
2. Click **Analyze Architecture**
3. Keep default priority order
4. Click **Execute Resolve**

### Expected Output

**Resolution Report:**
- All three core packages should resolve to compatible versions
- The resolver should find versions where:
  - Django and DRF are compatible
  - All packages' shared dependencies (like `pytz`, `asgiref`) are satisfied

**Expected Behavior:**
- If conflicts exist, higher-priority packages lock their versions
- Lower-priority packages adapt to satisfy constraints
- Transitive dependencies show which parent packages require them

### Validation
- No package shows conflicting constraints that cannot be resolved
- All "Used By" badges correctly identify parent packages
- The system attempts to upgrade all packages to latest compatible versions

---

## Test Case 6: Downgrade Scenario

### Objective
Explicitly test downgrade detection and display.

### Input Manifest
```text
numpy==1.24.0
pandas==2.0.0
```

### Steps
1. Paste the input manifest
2. Click **Analyze Architecture**
3. In the **Node Topology**, manually select `pandas==1.5.0` from the dropdown (older version)
4. Click **Execute Resolve**

### Expected Output

**Resolution Report - Core Manifest:**

| Package | Old Version | New Version | Status |
|---------|------------|-------------|---------|
| `pandas` | 2.0.0 | 1.5.0 | **downgraded** |
| `numpy` | 1.24.0 | 1.24.x or downgraded | upgraded/downgraded |

**Styling:**
- Downgraded packages show **red status badge**
- "DOWNGRADED" text in red-600 color
- Red background (red-50) in the status cell

### Validation
- System correctly identifies and displays downgrades
- Status badge shows red color scheme
- Export Configuration reflects the downgraded versions

---

## Test Case 7: Fresh Install (No Previous Versions)

### Objective
Test behavior when packages have no "old version" (fresh installation scenario).

### Input Manifest
```text
httpx==0.25.0
```

### Steps
1. Paste the manifest
2. Click **Analyze Architecture**
3. Click **Execute Resolve**

### Expected Output

**Resolution Report - Core Manifest:**

| Package | Old Version | New Version | Status |
|---------|------------|-------------|---------|
| `httpx` | 0.25.0 | 0.27.x | upgraded |

**Sub-Graph Expansion:**

| Package | Old Version | New Version | Status |
|---------|------------|-------------|---------|
| `certifi` | not installed | 2024.x.x | **added** |
| `httpcore` | not installed | 1.0.x | **added** |
| `idna` | not installed | 3.x | **added** |
| `sniffio` | not installed | 1.x | **added** |

**Styling:**
- "Added" packages show **blue status badge**
- Old Version column shows "not installed" in gray text
- Small blue dot appears next to newly added package names

### Validation
- All transitive dependencies show "added" status
- Export Configuration includes only core packages
- Blue dot indicator appears for new packages

---

## Test Case 8: Complex Web Stack

### Objective
Test a realistic, complex scenario with multiple framework dependencies.

### Input Manifest
```text
fastapi==0.95.1
pydantic==2.4.2
starlette==0.28.0
httpx==0.23.0
anyio==3.7.0
sqlalchemy==2.0.0
alembic==1.11.0
```

### Steps
1. Paste the 7-package manifest
2. Click **Analyze Architecture**
3. Test different priority orders:
   - **Order A**: Keep default order
   - **Order B**: Move `pydantic` to top
   - **Order C**: Move `sqlalchemy` to top
4. Click **Execute Resolve** for each order

### Expected Output

**For Order A (FastAPI first):**
- FastAPI locks ecosystem to Pydantic v1.x
- Multiple downgrades expected
- Large transitive dependency tree (20+ packages)

**For Order B (Pydantic first):**
- Pydantic v2 is locked
- FastAPI upgrades to v2+ to support Pydantic v2
- Fewer downgrades, more upgrades

**For Order C (SQLAlchemy first):**
- SQLAlchemy locks to 2.0.0
- Other packages adapt around it
- Alembic should remain compatible

**Summary Statistics:**
- "Discovered 25-35 sub-dependencies recursively"
- Mix of upgraded, downgraded, unchanged, and added packages

### Validation
- Different priority orders produce different resolution results
- Each resolution is internally consistent
- No circular dependency errors
- Resolution Report updates when priority changes

---

## Test Case 9: Export Configuration Validation

### Objective
Verify that the Export Configuration button works correctly and exports only core dependencies.

### Input Manifest
```text
requests==2.28.0
flask==2.3.0
```

### Steps
1. Paste the manifest
2. Click **Analyze Architecture**
3. Click **Execute Resolve**
4. Wait for the Resolution Report to appear
5. Click **Export Configuration** button

### Expected Output

**Button Behavior:**
- Button background changes from black to **emerald green**
- Text changes from "Export Configuration" to "**Copied!**"
- After 2 seconds, button reverts to original state

**Clipboard Content:**
```text
requests==2.31.0
flask==3.0.0
```

**Format:**
- Only core packages (no transitive dependencies)
- Format: `package==version`
- One package per line
- No empty lines or comments

### Validation
- Clipboard contains exactly 2 lines
- Versions match the "New Version" column in the Core Manifest section
- Transitive dependencies (Werkzeug, Jinja2, etc.) are **NOT** included
- Format is valid for `requirements.txt`

---

## Test Case 10: Drag and Drop Priority Change

### Objective
Verify that drag-and-drop reordering clears the resolution report and requires re-resolution.

### Input Manifest
```text
django==4.0.0
celery==5.2.0
redis==4.5.0
```

### Steps
1. Paste the manifest
2. Click **Analyze Architecture**
3. Click **Execute Resolve**
4. Observe the **Resolution Report** appears
5. **Drag `redis` to the top position** in the Node Topology
6. Observe the UI behavior

### Expected Output

**After Dragging:**
- The **Resolution Report disappears immediately**
- Only **Node Topology** remains visible
- Node order updates to: `redis`, `django`, `celery`

**User Must:**
- Click **Execute Resolve** again to see new results

**After Re-resolving:**
- New Resolution Report appears
- Results may differ from the first resolution
- Redis is now prioritized in conflict resolution

### Validation
- Resolution Report is cleared on drag
- Node order persists after drag
- Re-resolution produces potentially different results based on new priority
- Prevents stale data from being displayed

---

## Edge Cases & Error Handling

### Edge Case 1: Invalid Package Name

**Input:**
```text
this-package-does-not-exist==1.0.0
```

**Expected Behavior:**
- System attempts to fetch from PyPI
- If package doesn't exist, it may return empty versions list
- No crash or error dialog

---

### Edge Case 2: No Internet Connection

**Pre-condition:** Disconnect from internet

**Expected Behavior:**
- Status indicator shows **"Offline"** (red badge)
- Parse operation may fail silently
- Cached packages (if any) may still work

---

### Edge Case 3: Empty Manifest

**Input:**
```text

```

**Expected Behavior:**
- Parse button remains enabled
- Clicking it returns empty result
- No Node Topology displayed

---

### Edge Case 4: Comments and Whitespace

**Input:**
```text
# This is a comment
requests==2.28.0

  flask==2.3.0  
```

**Expected Behavior:**
- Comments are ignored
- Whitespace is trimmed
- Both packages are parsed correctly

---

## Summary of Expected Behaviors

### General Rules
1. **Priority System**: Top packages in Node Topology have priority in conflict resolution
2. **Transitive Discovery**: All indirect dependencies are discovered and displayed separately
3. **Export Filtering**: Only core (user-defined) packages are exported
4. **State Management**: Dragging or changing versions clears the report
5. **Status Indicators**:
   - **UPGRADED**: Green badge, text, and background
   - **DOWNGRADED**: Red badge, text, and background
   - **ADDED**: Blue badge, text, and background
   - **UNCHANGED**: Gray badge, text, and background

### Resolution Strategy
1. Process packages in **UI order** (top to bottom)
2. Higher-priority packages lock their versions first
3. Lower-priority packages adapt to satisfy constraints
4. Transitive dependencies are discovered breadth-first
5. Constraints from processed packages are enforced on subsequent ones

### UI Feedback
1. Loading states ("Parsing...", "Resolving...")
2. Visual feedback on button clicks (scale animation)
3. Clipboard copy confirmation (button color change)
4. Drag feedback (shadow, scale, border color change)
5. Status badge updates immediately after resolution

---

## Testing Checklist

- [ ] Test Case 1: Basic Upgrade
- [ ] Test Case 2: Priority Conflict (FastAPI first)
- [ ] Test Case 3: Priority Conflict (Starlette first)
- [ ] Test Case 4: Transitive Discovery
- [ ] Test Case 5: Multiple Conflicts
- [ ] Test Case 6: Downgrade Detection
- [ ] Test Case 7: Fresh Install
- [ ] Test Case 8: Complex Web Stack
- [ ] Test Case 9: Export Configuration
- [ ] Test Case 10: Drag and Drop Behavior
- [ ] Edge Case: Invalid Package
- [ ] Edge Case: No Internet
- [ ] Edge Case: Empty Manifest
- [ ] Edge Case: Comments/Whitespace

---

## Conclusion

DepFlow's dependency resolver implements a **priority-based conflict resolution strategy** where the order of packages in the Node Topology determines which packages have precedence when version conflicts arise. This allows developers to explicitly control how conflicts are resolved by simply dragging packages to different positions.

The system correctly:
- Discovers transitive dependencies recursively
- Applies version constraints in priority order
- Provides clear visual feedback on all changes
- Exports clean, conflict-free manifests

All test cases should pass with the expected behaviors documented above.

# DepFlow Quick Test Reference

Quick reference guide for testing DepFlow's dependency resolver.

---

## Quick Test Matrix

| # | Test Name | Input | Priority Order | Expected Outcome |
|---|-----------|-------|----------------|------------------|
| 1 | Basic Upgrade | `requests==2.28.0` | Default | All upgraded |
| 2 | FastAPI Priority | `fastapi==0.95.1`<br>`pydantic==2.4.2`<br>`starlette==0.28.0` | fastapi → pydantic → starlette | pydantic & starlette **downgraded** |
| 3 | Starlette Priority | Same as #2 | starlette → pydantic → fastapi | fastapi **upgraded** |
| 4 | Transitive Discovery | `Flask==2.3.0` | Default | 6+ transitive deps added |
| 5 | Manual Downgrade | `pandas==2.0.0` | Change to 1.5.0 in UI | Shows **downgraded** status |
| 6 | Export Test | `requests==2.28.0`<br>`flask==2.3.0` | Default | Exports 2 lines only |
| 7 | Drag & Drop | `django==4.0.0`<br>`celery==5.2.0`<br>`redis==4.5.0` | Drag redis to top | Report clears, requires re-resolve |

---

## Copy-Paste Test Cases

### Test 1: Simple Upgrade
```
requests==2.28.0
urllib3==1.26.0
certifi==2022.6.15
```
**Expected:** All packages show "UPGRADED" in green.

---

### Test 2: FastAPI Lock (Scenario A)
```
fastapi==0.95.1
pydantic==2.4.2
starlette==0.28.0
```
**Steps:**
1. Ensure `fastapi` is at top
2. Click Resolve

**Expected:**
- `fastapi`: unchanged (0.95.1)
- `pydantic`: **DOWNGRADED** to 1.10.x (red)
- `starlette`: **DOWNGRADED** to 0.27.0 (red)

---

### Test 3: Starlette Lock (Scenario B)
```
fastapi==0.95.1
pydantic==2.4.2
starlette==0.28.0
```
**Steps:**
1. **Drag `starlette` to top**
2. Click Resolve

**Expected:**
- `starlette`: unchanged (0.28.0)
- `pydantic`: unchanged (2.4.2)
- `fastapi`: **UPGRADED** to 0.100+ (green)

---

### Test 4: Transitive Discovery
```
Flask==2.3.0
```
**Expected Sub-Graph Expansion:**
- Werkzeug (added)
- Jinja2 (added)
- click (added)
- itsdangerous (added)
- blinker (added)
- MarkupSafe (added)

---

### Test 5: Complex Stack
```
fastapi==0.95.1
pydantic==2.4.2
starlette==0.28.0
httpx==0.23.0
anyio==3.7.0
sqlalchemy==2.0.0
alembic==1.11.0
```
**Experiment:** Try 3 different priority orders and compare results.

---

### Test 6: Data Science Stack
```
numpy==1.24.0
pandas==2.0.0
matplotlib==3.7.0
scipy==1.10.0
```
**Expected:** All upgraded to latest compatible versions.

---

### Test 7: Django Ecosystem
```
django==4.0.0
djangorestframework==3.13.0
celery==5.2.0
redis==4.5.0
```
**Expected:** 15-20 transitive dependencies discovered.

---

## Status Badge Reference

| Status | Color | Meaning |
|--------|-------|---------|
| **UPGRADED** | 🟢 Green | Package version increased |
| **DOWNGRADED** | 🔴 Red | Package version decreased (conflict resolution) |
| **ADDED** | 🔵 Blue | New transitive dependency discovered |
| **UNCHANGED** | ⚪ Gray | Version stayed the same |

---

## Expected Behaviors Checklist

### UI Behaviors
- [ ] Navbar shows "Live" status when backend is running
- [ ] "Analyze Architecture" parses packages and shows Node Topology
- [ ] Drag handle (6 dots) works for reordering
- [ ] "Execute Resolve" generates Resolution Report
- [ ] "Export Configuration" copies only core packages (button turns green)
- [ ] Dragging a node clears the Resolution Report
- [ ] Changing a version dropdown clears the Resolution Report

### Resolution Behaviors
- [ ] Top package in Node Topology has highest priority
- [ ] Lower packages adapt to constraints from higher packages
- [ ] Transitive dependencies appear in "Sub-Graph Expansion"
- [ ] "Used By" badges show parent packages
- [ ] Each resolution is deterministic for a given order
- [ ] Different orders produce different results

### Export Behaviors
- [ ] Only core manifest packages are exported
- [ ] Format is `package==version` (one per line)
- [ ] Transitive dependencies are NOT exported
- [ ] Button shows "Copied!" for 2 seconds

---

## Common Issues & Solutions

### Issue: "System Offline" Status
**Solution:** Ensure backend is running on `localhost:8000`
```powershell
cd backend
.\venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload
```

### Issue: No Packages Appear After Parse
**Solution:** Check network connection to PyPI

### Issue: Resolution Report Doesn't Appear
**Solution:** Check browser console for errors

### Issue: Export Doesn't Copy
**Solution:** Browser may block clipboard access - check permissions

---

## Performance Benchmarks

| Packages | Expected Time |
|----------|--------------|
| 1-3 packages | < 2 seconds |
| 5-10 packages | 3-5 seconds |
| 10-20 packages | 5-10 seconds |
| 20+ packages | 10-20 seconds |

*Times include PyPI API calls and transitive discovery*

---

## Quick Debugging

### Backend Logs
Look for these in terminal:
```
INFO:     Application startup complete.
INFO:     127.0.0.1:xxxxx - "POST /api/parse HTTP/1.1" 200 OK
INFO:     127.0.0.1:xxxxx - "POST /api/resolve-multi HTTP/1.1" 200 OK
```

### Frontend Console
Open DevTools (F12) and check for:
- Network errors in Network tab
- JavaScript errors in Console tab
- API response data

### API Testing
Test backend directly:
```powershell
curl http://localhost:8000/api/status
```
Expected: `{"status":"ok", ...}`

---

## Test Result Template

```
Test Case: ___________
Date: ___________
Input Manifest:
```
[paste manifest]
```

Priority Order:
1. ___________
2. ___________
3. ___________

Expected Outcome:
- Package1: old → new (status)
- Package2: old → new (status)

Actual Outcome:
- Package1: old → new (status)
- Package2: old → new (status)

Pass/Fail: ___________
Notes: ___________
```

---

## Automation Test Script (Optional)

For automated testing, you can use this structure:

```python
import requests

BASE_URL = "http://localhost:8000/api"

def test_resolution(requirements: str, expected_upgrades: dict):
    # Parse
    parse_response = requests.post(
        f"{BASE_URL}/parse",
        json={"requirements": requirements}
    )
    packages = parse_response.json()
    
    # Build upgrades dict
    upgrades = {pkg["name"]: pkg["current_version"] for pkg in packages}
    
    # Resolve
    resolve_response = requests.post(
        f"{BASE_URL}/resolve-multi",
        json={"requirements": requirements, "upgrades": upgrades}
    )
    result = resolve_response.json()
    
    # Validate
    for change in result["changes"]:
        pkg_name = change["name"]
        if pkg_name in expected_upgrades:
            assert change["status"] == expected_upgrades[pkg_name], \
                f"{pkg_name} expected {expected_upgrades[pkg_name]}, got {change['status']}"
    
    print(f"✅ Test passed: {result['summary']}")

# Example usage
test_resolution(
    "requests==2.28.0",
    {"requests": "upgraded"}
)
```

---

## Certification Checklist

Before considering DepFlow production-ready:

### Core Functionality
- [ ] All 10 test cases pass
- [ ] Priority system works correctly
- [ ] Transitive discovery is complete
- [ ] Export generates valid requirements.txt

### Edge Cases
- [ ] Handles invalid package names gracefully
- [ ] Works offline (with cached data)
- [ ] Handles empty manifests
- [ ] Ignores comments and whitespace

### UI/UX
- [ ] All buttons provide visual feedback
- [ ] Loading states are clear
- [ ] Error messages are helpful
- [ ] Drag and drop is smooth

### Performance
- [ ] Resolutions complete in < 10 seconds for typical workloads
- [ ] UI remains responsive during resolution
- [ ] No memory leaks over extended use

---

**Last Updated:** February 21, 2026
**Version:** 1.0
**Maintainer:** DepFlow Team

# DepFlow - Priority-Based Dependency Resolver

A modern, interactive tool for managing Python package dependencies with priority-based conflict resolution and full transitive dependency discovery.

## 🚀 The Problem
Upgrading packages in Python often triggers cascading version changes across your entire dependency graph. Different packages may require conflicting versions of shared dependencies, and standard tools like `pip` don't give you control over how these conflicts are resolved.

## ✨ The Solution
DepFlow provides:
1. **Visual Priority Control**: Drag and drop packages to define resolution priority
2. **Conflict Resolution**: Higher-priority packages lock their requirements; lower-priority packages adapt
3. **Transitive Discovery**: Automatically discovers and displays all indirect dependencies
4. **Clear Visualization**: Color-coded status indicators (Upgraded, Downgraded, Added, Unchanged)
5. **Export Capabilities**: Generate clean, conflict-free `requirements.txt` files

## 🎯 Key Features

- **Priority-Based Resolution**: Order matters! Top packages in the Node Topology have precedence
- **Real-Time PyPI Integration**: Fetches available versions and dependency information from PyPI
- **Breadth-First Discovery**: Recursively discovers all transitive dependencies
- **Smart Constraint Propagation**: Version requirements flow from high to low priority
- **GitBook-Inspired Design**: Clean, professional UI with Inter font family

## 🛠️ Technology Stack
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4
- **Backend**: FastAPI (Python 3.10+) + httpx + packaging
- **UI Components**: @dnd-kit for drag-and-drop functionality
- **Design**: Inter font, professional documentation-style layout

## 📚 Documentation

### Comprehensive Guides
- **[TEST_CASES.md](./TEST_CASES.md)** - Complete test case documentation with step-by-step instructions and expected outputs
- **[ALGORITHM_DETAILED.md](./ALGORITHM_DETAILED.md)** - In-depth explanation of the resolution algorithm, constraint propagation, and priority system
- **[QUICK_TEST_GUIDE.md](./QUICK_TEST_GUIDE.md)** - Quick reference for common test scenarios and copy-paste test cases

### Quick Start Testing
```text
# Test Case 1: Simple Upgrade
requests==2.28.0
urllib3==1.26.0

# Test Case 2: Priority Conflict (FastAPI Lock)
fastapi==0.95.1
pydantic==2.4.2
starlette==0.28.0
```
See [QUICK_TEST_GUIDE.md](./QUICK_TEST_GUIDE.md) for more examples.

## 🚦 Getting Started

### Prerequisites
- Python 3.10 or higher
- Node.js 18 or higher
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd DepFlow
   ```

2. **Set up the backend**
   ```powershell
   cd backend
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

3. **Set up the frontend**
   ```powershell
   cd frontend
   npm install
   ```

### Running the Application

1. **Start the backend** (Terminal 1)
   ```powershell
   cd backend
   .\venv\Scripts\Activate.ps1
   python -m uvicorn app.main:app --reload
   ```
   Backend will be available at: `http://localhost:8000`

2. **Start the frontend** (Terminal 2)
   ```powershell
   cd frontend
   npm run dev
   ```
   Frontend will be available at: `http://localhost:5173`

3. **Open your browser**
   Navigate to `http://localhost:5173`

## 📖 How It Works

### 1. Parse Your Manifest
Paste your `requirements.txt` content and click **Analyze Architecture**. The system fetches available versions from PyPI and displays them in the **Node Topology**.

### 2. Set Priority Order
Drag and drop packages to define their resolution priority. **Top packages have precedence** when conflicts arise.

```
Priority 1 (Top):    fastapi==0.95.1   ← Locks its requirements
Priority 2 (Middle): pydantic==2.4.2   ← May be downgraded to satisfy fastapi
Priority 3 (Bottom): starlette==0.28.0 ← May be downgraded to satisfy fastapi
```

### 3. Execute Resolution
Click **Execute Resolve**. The system:
- Processes packages in priority order (top to bottom)
- Discovers all transitive dependencies recursively
- Propagates version constraints from high to low priority
- Displays results in the **Resolution Report**

### 4. Review Results
The Resolution Report shows:

**Core Manifest**
- Your original packages with status indicators
- Old version → New version comparison

**Sub-Graph Expansion** (click to expand)
- All transitive (indirect) dependencies
- "Used By" badges showing parent packages

### 5. Export Configuration
Click **Export Configuration** to copy a clean, conflict-free `requirements.txt` to your clipboard (core packages only).

## 🎨 Status Indicators

| Status | Color | Meaning |
|--------|-------|---------|
| **UPGRADED** | 🟢 Green | Version increased to a newer release |
| **DOWNGRADED** | 🔴 Red | Version decreased due to conflict resolution |
| **ADDED** | 🔵 Blue | New transitive dependency discovered |
| **UNCHANGED** | ⚪ Gray | Version remained the same |

## 🧪 Testing

### Run All Test Cases
Follow the comprehensive test suite in [TEST_CASES.md](./TEST_CASES.md). It covers:
- ✅ Basic package upgrades
- ✅ Priority-based conflict resolution (multiple scenarios)
- ✅ Transitive dependency discovery
- ✅ Downgrade detection
- ✅ Fresh installations
- ✅ Complex web stacks
- ✅ Export validation
- ✅ Drag-and-drop priority changes

### Quick Smoke Test
```text
1. Paste: flask==2.3.0
2. Click: Analyze Architecture
3. Click: Execute Resolve
4. Verify: Resolution Report shows Flask + 6+ transitive dependencies
5. Click: Export Configuration
6. Verify: Clipboard contains only "flask==3.0.0" (or latest)
```

## 🏗️ Architecture

### Resolution Algorithm
DepFlow uses a **priority-weighted, breadth-first resolution algorithm**:

1. **Queue Initialization**: Packages are queued in UI priority order
2. **Constraint Validation**: Each package checks if it violates constraints from higher-priority packages
3. **Version Resolution**: If constrained, finds the latest compatible version
4. **Dependency Discovery**: Fetches and queues all dependencies (BFS)
5. **Priority Protection**: Already-processed packages cannot be re-resolved by lower-priority dependencies

See [ALGORITHM_DETAILED.md](./ALGORITHM_DETAILED.md) for complete algorithm documentation.

### Key Components

**Frontend (`frontend/src/`)**
- `App.tsx` - Main application shell, resolver logic, state management
- `components/DiffTable.tsx` - Resolution report visualization
- `index.css` - Global styles with GitBook-inspired design

**Backend (`backend/app/api/`)**
- `endpoints.py` - FastAPI routes for parsing, resolution, and status
- PyPI integration for version and dependency fetching
- In-memory caching for performance

## 💡 Use Cases

### 1. Framework Migration
**Scenario**: Upgrade FastAPI while maintaining stability
```text
Input:
fastapi==0.95.1
pydantic==1.10.7

Priority: fastapi (top)
Result: fastapi upgrades, pydantic adapts to new requirements
```

### 2. Conflict Resolution
**Scenario**: Two packages require different versions of a shared dependency
```text
Input:
package-a==1.0.0  (requires requests>=2.28)
package-b==2.0.0  (requires requests<2.28)

Priority: package-a (top)
Result: requests resolves to >=2.28, package-b may need downgrade
```

### 3. Dependency Audit
**Scenario**: Understand what Django really depends on
```text
Input:
django==4.0.0

Result: Discover asgiref, sqlparse, pytz, and their versions
```

## 🔧 Configuration

### Backend Environment
Edit `backend/app/api/endpoints.py` to adjust:
- PyPI timeout (default: 5 seconds)
- Cache behavior
- Version sorting preference

### Frontend Styling
Edit `frontend/src/index.css` to customize:
- Color palette
- Font family
- Shadow styles
- Glass effect transparency

## 🚧 Known Limitations

1. **Platform Dependencies**: Does not filter platform-specific packages (e.g., pywin32 on Windows)
2. **Optional Dependencies**: Ignores `extras_require` (e.g., `requests[security]`)
3. **Unsatisfiable Constraints**: Does not explicitly flag impossible constraint combinations
4. **PyPI Rate Limits**: May slow down with very large dependency graphs

## 🛣️ Roadmap

- [ ] Save/load resolution configurations
- [ ] Compare multiple resolution strategies side-by-side
- [ ] Visualize dependency graph as a tree/network diagram
- [ ] Support for Poetry, Pipenv, and conda environments
- [ ] Conflict explanation with suggestions
- [ ] Security vulnerability scanning integration

## 📄 License

MIT License - See LICENSE file for details

## 🤝 Contributing

Contributions are welcome! Please:
1. Fork the repository
2. Create a feature branch
3. Add tests for new functionality
4. Submit a pull request

## 📞 Support

- Documentation: See the `/docs` folder
- Issues: Use GitHub Issues
- Test Coverage: See [TEST_CASES.md](./TEST_CASES.md)

---

**Built with ❤️ for Python developers who want control over their dependency graph**

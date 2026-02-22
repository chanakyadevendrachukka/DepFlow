from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Optional
import re
import httpx
from packaging.version import parse as parse_version
from packaging.specifiers import SpecifierSet
from packaging.requirements import Requirement
import asyncio

router = APIRouter()

# Simple in-memory cache for PyPI data
PYPI_VERSIONS = {}
PYPI_REQUIREMENTS = {} # (name, version) -> List[str]

async def get_package_versions(package_name: str) -> List[str]:
    """Fetch all available versions for a package."""
    if package_name in PYPI_VERSIONS:
        return PYPI_VERSIONS[package_name]
    
    url = f"https://pypi.org/pypi/{package_name}/json"
    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(url, timeout=5.0)
            if response.status_code == 200:
                data = response.json()
                versions = sorted(
                    data["releases"].keys(), 
                    key=lambda v: parse_version(v), 
                    reverse=True
                )
                PYPI_VERSIONS[package_name] = versions
                return versions
        except Exception: pass
    return []

async def get_package_requirements(package_name: str, version: str) -> List[str]:
    """Fetch requirements (requires_dist) for a specific version."""
    key = (package_name, version)
    if key in PYPI_REQUIREMENTS:
        return PYPI_REQUIREMENTS[key]
    
    url = f"https://pypi.org/pypi/{package_name}/{version}/json"
    async with httpx.AsyncClient() as client:
        try:
            response = await client.get(url, timeout=5.0)
            if response.status_code == 200:
                data = response.json()
                reqs = data.get("info", {}).get("requires_dist") or []
                
                # Keep only core requirements, filter out optional extras
                clean_reqs = []
                for r in reqs:
                    if "extra ==" not in r: # Basic cleanup of optional deps
                        clean_reqs.append(r)
                
                PYPI_REQUIREMENTS[key] = clean_reqs
                return clean_reqs
        except Exception: pass
    return []

def parse_requirement_string(req_str: str):
    """Robustly parse PEP 508 requirement strings."""
    try:
        # Using official packaging.requirements for accuracy
        req = Requirement(req_str)
        return req.name.lower(), req.specifier
    except Exception:
        # Simple regex fallback if packaging fails on weird strings
        match = re.match(r"^([a-zA-Z0-9_\-\[\]]+)", req_str)
        if match:
            return match.group(1).lower(), SpecifierSet("")
    return None, None

class PackageInfo(BaseModel):
    name: str
    version: str

class DependencyChange(BaseModel):
    name: str
    old_version: str
    new_version: str
    status: str  # "upgraded", "downgraded", "unchanged", "added"
    parents: List[str] = [] # List of packages that depend on this one
    parent_constraints: Dict[str, str] = {} # Map of parent -> version constraint
    conflicting_constraints: List[str] = [] # List of parent names with unsatisfied constraints
    is_transitive: bool = False

class ResolutionResult(BaseModel):
    changes: List[DependencyChange]
    summary: str

def parse_requirements(req_text: str) -> List[PackageInfo]:
    packages = []
    lines = req_text.strip().split("\n")
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        
        # Simple parser for package==version or package>=version
        match = re.match(r"^([a-zA-Z0-9_\-\[\]]+)([=><!]{1,2})([a-zA-Z0-9.\-_]+)$", line)
        if match:
            name, op, version = match.groups()
            packages.append(PackageInfo(name=name.lower(), version=version))
        else:
            # Fallback for name only
            packages.append(PackageInfo(name=line.lower(), version="latest"))
    return packages

class PackageWithVersions(BaseModel):
    name: str
    current_version: str
    available_versions: List[str]

class MultiUpgradeRequest(BaseModel):
    requirements: str
    upgrades: Dict[str, str]  # package_name -> target_version

@router.post("/parse", response_model=List[PackageWithVersions])
async def parse_and_get_versions(req: Dict[str, str]):
    if "requirements" not in req:
        raise HTTPException(status_code=400, detail="requirements field is required")
    
    parsed = parse_requirements(req["requirements"])
    
    # Use gather to fetch all PyPI version list in parallel
    tasks = [get_package_versions(pkg.name) for pkg in parsed]
    all_versions = await asyncio.gather(*tasks)
    
    result = []
    for pkg, versions in zip(parsed, all_versions):
        # Always ensure the user's current version is in the list
        if pkg.version not in versions and pkg.version != "latest":
            versions = [pkg.version] + versions
            
        result.append(PackageWithVersions(
            name=pkg.name,
            current_version=pkg.version,
            available_versions=versions # Showing all versions pulled from registry as requested
        ))
    return result

@router.post("/resolve-multi", response_model=ResolutionResult)
async def resolve_multi_dependencies(req: MultiUpgradeRequest):
    parsed_reqs = parse_requirements(req.requirements)
    current_packages = {p.name: p.version for p in parsed_reqs}
    original_manifest_names = {p.name for p in parsed_reqs}
    final_versions = current_packages.copy()
    
    # Priority-based resolution (BFS-style for full transitive discovery)
    queue = list(req.upgrades.items()) # (pkg_name, target_v)
    processed = set() # Track (pkg_name, version) pairs to avoid infinite loops
    processed_packages = set() # Track which root packages have been processed
    
    # Track metadata
    change_reasons: Dict[str, str] = {} # pkg -> reason
    active_constraints: Dict[str, List] = {} # dep_name -> list of (SpecifierSet, parent)
    package_parents: Dict[str, set] = {} # pkg -> set of parents
    package_constraints: Dict[str, Dict[str, str]] = {} # pkg -> {parent: constraint_str}

    while queue:
        pkg_name, target_v = queue.pop(0)
        
        # Skip if we've already processed this exact package+version combination
        if (pkg_name, target_v) in processed:
            continue
        
        # For root packages from original manifest, only process once (any version)
        if pkg_name in original_manifest_names and pkg_name in processed_packages:
            continue
        
        processed.add((pkg_name, target_v))
        if pkg_name in original_manifest_names:
            processed_packages.add(pkg_name)

        # A. Existing Constraints Validation
        # If this is a core package, it should try to satisfy its own target version 
        # but RESPECT constraints from higher priority packages above it.
        if pkg_name in active_constraints:
            for spec, parent in active_constraints[pkg_name]:
                if not spec.contains(target_v):
                    # Find highest version satisfying the constraint
                    all_v = await get_package_versions(pkg_name)
                    found = False
                    for v in reversed(all_v): # Try latest first
                        if spec.contains(v):
                            target_v = v
                            change_reasons[pkg_name] = f"Constraint from {parent}"
                            found = True
                            break
                    if not found:
                        # No version satisfies. We'll stick to target but status should reflect error
                        # For now, just keep target_v
                        pass
                    break

        final_versions[pkg_name] = target_v
        if pkg_name not in change_reasons:
            is_core = pkg_name in original_manifest_names
            change_reasons[pkg_name] = "manual" if is_core else "transitive-discovery"

        # B. Proactively fix/propagate to children
        deps = await get_package_requirements(pkg_name, target_v)
        for r_str in deps:
            dep_name, spec = parse_requirement_string(r_str)
            if not dep_name: continue
            
            # Record parent relationship
            if dep_name not in package_parents: package_parents[dep_name] = set()
            package_parents[dep_name].add(pkg_name)

            if dep_name not in active_constraints: active_constraints[dep_name] = []
            active_constraints[dep_name].append((spec, pkg_name))
            
            # Record constraint string for UI
            if dep_name not in package_constraints: package_constraints[dep_name] = {}
            constraint_str = str(spec) if spec else ""
            # Store "any" for empty constraints for better UI display
            package_constraints[dep_name][pkg_name] = constraint_str if constraint_str else "any"
            
            # PRIORITY PROTECTION: Don't modify packages from the original manifest
            # These are user-specified and have the highest priority
            if dep_name in original_manifest_names:
                continue
            
            # Check if we need to resolve/update this dependency
            # We need to check against ALL accumulated constraints, not just the current one
            current_v = final_versions.get(dep_name)
            needs_resolution = False
            
            if not current_v:
                needs_resolution = True
            else:
                # Check if current version satisfies ALL constraints from all parents
                for constraint_spec, _ in active_constraints[dep_name]:
                    if constraint_spec and not constraint_spec.contains(current_v):
                        needs_resolution = True
                        break
            
            if needs_resolution:
                # Find a version that satisfies ALL constraints from all parents
                dep_v_list = await get_package_versions(dep_name)
                found_v = None
                
                for v in reversed(dep_v_list):
                    # Check if this version satisfies ALL parent constraints
                    satisfies_all = True
                    for constraint_spec, _ in active_constraints[dep_name]:
                        if constraint_spec and not constraint_spec.contains(v):
                            satisfies_all = False
                            break
                    
                    if satisfies_all:
                        found_v = v
                        break
                
                if found_v:
                    old_version = final_versions.get(dep_name)
                    final_versions[dep_name] = found_v
                    if not current_v: 
                        change_reasons[dep_name] = "transitive-discovery"
                    else: 
                        change_reasons[dep_name] = f"Constraint from {pkg_name}"
                    
                    # Add to queue to process its dependencies
                    # Only add if we haven't processed this exact version yet
                    if (dep_name, found_v) not in processed:
                        queue.append((dep_name, found_v))
                else:
                    # No version satisfies all constraints - CONFLICT DETECTED
                    # Try to pick the best fallback version that satisfies the most constraints
                    
                    # Strategy 1: Try current version if exists
                    # Strategy 2: Try to find version satisfying highest-priority parent
                    # Strategy 3: Pick latest version
                    fallback_v = current_v
                    if not fallback_v:
                        # Try each constraint from high to low priority and find a satisfying version
                        for constraint_spec, parent in active_constraints[dep_name]:
                            if constraint_spec:
                                for v in reversed(dep_v_list):
                                    if constraint_spec.contains(v):
                                        fallback_v = v
                                        break
                                if fallback_v:
                                    break
                        # If still no fallback, use latest
                        if not fallback_v:
                            fallback_v = dep_v_list[0] if dep_v_list else "unknown"
                    
                    final_versions[dep_name] = fallback_v
                    change_reasons[dep_name] = "conflict-fallback"
                    
                    # Process fallback version's dependencies if not already processed
                    if (dep_name, fallback_v) not in processed:
                        queue.append((dep_name, fallback_v))

    # Post-process to accurately determine conflicts based on FINAL versions
    package_conflicts = {}
    for pkg, final_v in final_versions.items():
        if pkg in active_constraints:
            conflicts = []
            for spec, parent in active_constraints[pkg]:
                if spec and str(spec).strip() != "":
                    try:
                        if not spec.contains(final_v):
                            conflicts.append(parent)
                    except Exception:
                        # If version parsing fails (e.g. "unknown"), it's a conflict
                        conflicts.append(parent)
            if conflicts:
                package_conflicts[pkg] = conflicts

    # Calculate differences for UI
    changes = []
    for pkg, new_v in final_versions.items():
        old_v = current_packages.get(pkg, "not installed")
        is_transitive = pkg not in original_manifest_names
        
        status = "unchanged"
        if old_v == "not installed": 
            status = "added"
        elif old_v != new_v:
            try:
                # Use robust version comparison
                ov = parse_version(old_v)
                nv = parse_version(new_v)
                if nv > ov:
                    status = "upgraded"
                else:
                    status = "downgraded"
            except Exception:
                status = "upgraded" # fallback to generic upgrade label
        
        changes.append(DependencyChange(
            name=pkg,
            old_version=old_v,
            new_version=new_v,
            status=status,
            parents=sorted(list(package_parents.get(pkg, []))),
            parent_constraints=package_constraints.get(pkg, {}),
            conflicting_constraints=package_conflicts.get(pkg, []),
            is_transitive=is_transitive
        ))

    transitive_count = len([c for c in changes if c.is_transitive])
    return ResolutionResult(
        changes=sorted(changes, key=lambda x: (x.is_transitive, x.name)),
        summary=f"Resolved with Priority Order. Discovered {transitive_count} sub-dependencies recursively."
    )

@router.get("/status")
def get_status():
    return {"status": "ok", "message": "Dependency Resolver Engine is active", "version": "1.0.4-BETA"}

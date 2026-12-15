# BillX V3 RBAC Permission & Project-Scope Matrix

Every API route enforces:
1. `authenticate` — verifies JWT signature & active user state (`401` otherwise).
2. `authorize(permission)` — evaluates DB overrides in `RolePermission` or falls back to `DEFAULT_ROLE_PERMISSIONS` (deny-by-default; logs `DENIED` to `AuditLog` and returns `403`).
3. `requireProjectScope('projectId')` — ensures non-`ADMIN` users hold a `ProjectMember` row (or active `Investment` row for `INVESTOR`) on the requested `projectId`.

| Capability Group | ADMIN | PROJECT_MANAGER | SITE_ENGINEER | INVESTOR | FINANCIER |
| --- | :---: | :---: | :---: | :---: | :---: |
| `admin:users/roles/orgs`, `audit:read` | Allow | Deny | Deny | Deny | Deny |
| `project:create` / `update` / `members` / `billing:config` | Allow | Project-scoped | Deny | Deny | Deny |
| `boq:read` | Allow | Allow | Allow | Allow | Allow |
| `boq:write` / `boq:baseline:lock` | Allow | Allow | Deny | Deny | Deny |
| `dsr:read` / `measurement:read` | Allow | Allow | Allow | Allow | Deny |
| `dsr:write` / `measurement:write` | Allow | Allow | Allow | Deny | Deny |
| `dsr:approve` / `measurement:verify` | Allow | Allow | Deny | Deny | Deny |
| `rabill:read` | Allow | Allow | Allow (scoped) | Allow | Allow |
| `rabill:create` / `submit` / `pm:approve` | Allow | Allow | Deny | Deny | Deny |
| `rabill:comment` | Allow | Allow | Deny | Allow | Allow |
| `rabill:finance:approve` / `payment:record` | Allow | Allow | Deny | Deny | Allow |
| `inventory:read` / `fleet:read` / `manpower:read` | Allow | Allow | Allow | Read-only (4M) | Deny |
| `inventory:req_po` / `fleet:manage` | Allow | Allow | Deny | Deny | Deny |
| `inventory:grn_issue` / `fleet:log` / `manpower:log` | Allow | Allow | Allow | Deny | Deny |
| `expense:write` | Allow | Allow | Deny | Deny | Allow |
| `analytics:4m:read` / `analytics:evm:read` / `report:export` | Allow | Allow | Deny | Allow | Allow |
| `offline:sync` | Allow | Allow | Allow | Deny | Deny |

Runtime overrides can be managed safely by `ADMIN` via `PATCH /api/auth/permissions/matrix` in the Admin & RBAC console.

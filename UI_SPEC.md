# UI Specification – AgroMate

## High‑level navigation
```
/ (landing page – marketing)
/login  – OTP / password login page (shared)
/dashboard (role‑specific – redirects based on JWT.role)
  ├─ /farmer   – Farmer dashboard & screens
  ├─ /labourer – Labourer dashboard & screens
  ├─ /owner    – Machinery‑owner dashboard & screens
  └─ /admin    – Admin dashboard & screens
```

## Core components (React/Next)
| Component | File (suggested) | Description |
|-----------|------------------|-------------|
| **AuthProvider** | `src/context/AuthContext.tsx` | Provides JWT, user info, and role‑switcher to the app. |
| **RoleSwitcher** | `src/components/RoleSwitcher.tsx` | Dropdown in the header allowing the current user to switch between `farmer`, `labourer`, `owner`. Updates the JWT role claim via a lightweight API call (`/api/auth/switch-role`). |
| **ProtectedRoute** | `src/components/ProtectedRoute.tsx` | HOC that checks `auth.role` and renders the appropriate role‑specific layout or redirects to `/login`. |
| **DashboardLayout** | `src/layouts/DashboardLayout.tsx` | Common layout (header with RoleSwitcher, notification bell, side navigation). |
| **FarmerDashboard** | `src/pages/farmer/Dashboard.tsx` | Shows summary of active bookings, job posting button, recent notifications. |
| **FarmerJobForm** | `src/pages/farmer/JobForm.tsx` | Form for creating a new job (title, description, dates, required skills, equipment). |
| **FarmerSearchResults** | `src/pages/farmer/SearchResults.tsx` | List/Map view of labourers & machinery matching the farmer’s filters. Uses Leaflet map component. |
| **LabourerDashboard** | `src/pages/labourer/Dashboard.tsx` | List of open job offers, applied jobs, upcoming bookings. |
| **LabourerProfileForm** | `src/pages/labourer/ProfileForm.tsx` | Edit skills, availability calendar, wage, location (map picker). |
| **OwnerDashboard** | `src/pages/owner/Dashboard.tsx` | Overview of listed machines, rental requests, earnings chart. |
| **MachineForm** | `src/pages/owner/MachineForm.tsx` | CRUD form for adding/editing a machine (photos via Cloudinary, price, location). |
| **AdminDashboard** | `src/pages/admin/Dashboard.tsx` | Verification queue, complaints list, user‑management tools, analytics. |
| **NotificationBell** | `src/components/NotificationBell.tsx` | Icon with unread count; opens a drawer showing recent notifications. |
| **MapPicker** | `src/components/MapPicker.tsx` | Leaflet map allowing user to drop a pin for location fields (used in profile and job forms). |
| **RatingModal** | `src/components/RatingModal.tsx` | Modal displayed after a booking is marked completed, letting the reviewer submit a star rating and optional comment. |

## State management
- Use **React Context** (`AuthContext`) for authentication data and role.
- Use **React Query** (or SWR) for data fetching – jobs, labourer profiles, machines, notifications.
- Role‑specific data is scoped to the active role; switching calls `refreshAuth()` to get a new JWT with updated `role` claim.

## Flow example – Role switch
1. User logs in → receives JWT with `roles: ["farmer","labourer","owner"]` and default `role: "farmer"`.
2. `RoleSwitcher` displays the three options.
3. Selecting **Labourer** triggers `POST /api/auth/switch-role` (payload `{role: "labourer"}`).
4. Backend returns a new JWT containing `role: "labourer"`.
5. `AuthProvider` updates context, `ProtectedRoute` re‑evaluates and redirects to `/labourer`.

## Styling
- Tailwind CSS with a green/earthy palette (`bg-green-50`, `text-green-800`).
- Mobile‑first layout – components collapse into a drawer on <640px.
- Dark‑mode optional via Tailwind’s `media` strategy.

## Accessibility
- All interactive elements have ARIA labels.
- Keyboard navigation for the RoleSwitcher and map controls.
- Contrast ratios meet WCAG AA.

---

**Location**: The file is located at
[UI_SPEC.md](file:///c:/Users/Anushka/Desktop/Agromate_Project/AGENT_MD_v1/UI_SPEC.md)

You can open it in the IDE or any markdown viewer to see the full component list, routing map, and interaction flows.

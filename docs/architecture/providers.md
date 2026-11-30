# Providers

[← Architecture index](../../ARCHITECTURE.md)

Providers wrap the app in a specific order. New providers must slot into this hierarchy correctly.

```
ErrorBoundary
└── DatabaseProvider                                      Dexie db instance
    └── ThemeProvider                                     light, dark or system theme
        └── AppInitializationProvider                     seeds defaults, loads config
            └── RouterProvider
                └── App
                    └── ToastProvider                     toast notifications
                        └── VehiclesAndLocationsProvider  vehicles and locations, live
                            └── AssistantProvider         assistant state for every route, above Layout
                                └── Outlet
```

`VehiclesAndLocationsProvider` subscribes once to a Dexie `liveQuery` over vehicles and locations (`observeVehiclesAndLocations` in `app/data/repositories.ts`) and renders `FullscreenLoader` until the first read, so pages can build their initial state straight from the lists. Saves anywhere show up on every page without a reload. It sits above `AssistantProvider`, which reads from it.

`AssistantProvider` sits above every route so the conversation is not tied to one page; it lasts until the user starts a new one. It lives in `App`, inside `ToastProvider`, because `Toast` renders a router `Link` and so must stay inside the router.

`LayoutConfigProvider` is rendered inside `Layout.tsx` (wraps the main content area with tab bar/header state). `Layout` wraps `<Outlet />` in `PageTransition` for the enter animation.

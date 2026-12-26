# Providers

[← Architecture index](../ARCHITECTURE.md)

Order matters, new providers must slot into this hierarchy.

```tsx
<ErrorBoundary>
  {/* Dexie db instance */}
  <DatabaseProvider>
    {/* light, dark or system theme */}
    <ThemeProvider>
      {/* seeds defaults, loads config */}
      <AppInitializationProvider>
        <RouterProvider>
          <App>
            <ToastProvider>
              {/* vehicles and locations, live */}
              <VehiclesAndLocationsProvider>
                {/* assistant state for every route */}
                <AssistantProvider>
                  <Outlet>
```

- `VehiclesAndLocationsProvider` shows `FullscreenLoader` until the first `liveQuery` read, so pages can build initial state straight from the lists.
- `AssistantProvider` sits above every route so conversations survive navigation. It must stay inside the router because `Toast` renders a `Link`.
- `Layout.tsx` renders `LayoutConfigProvider` (tab bar and header state) and wraps `<Outlet />` in `PageTransition`.

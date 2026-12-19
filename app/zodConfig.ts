import { z } from 'zod';

// Zod probes for eval with new Function when each object schema is built, which the
// Content-Security-Policy in public/_headers blocks and reports as a violation on every page load.
// Imported first in main.tsx, since the probe runs as soon as a module defines a schema
z.config({ jitless: true });

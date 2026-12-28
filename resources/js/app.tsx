import { createInertiaApp } from '@inertiajs/react';
import type { ComponentType, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Layout } from './layout';

type PageModule = { default: ComponentType & { layout?: (page: ReactNode) => ReactNode } };
const pages = import.meta.glob<PageModule>('./pages/*.tsx');

createInertiaApp({
    title: (title) => (title ? `${title} · ProjectX` : 'ProjectX'),
    resolve: async (name) => {
        const page = (await pages[`./pages/${name}.tsx`]()).default;
        if (!['login', 'password', 'error', 'report-project', 'report-units'].includes(name)) page.layout ??= (children) => <Layout>{children}</Layout>;
        return page;
    },
    setup: ({ el, App, props }) => createRoot(el!).render(<App {...props} />),
    progress: { color: 'var(--color-primary-icon)' },
});

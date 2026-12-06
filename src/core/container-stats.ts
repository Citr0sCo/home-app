import { IStatModel } from '../services/stats-service/types/stat-model.type';

const normalise = (value: string | null | undefined): string =>
    (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Finds the container behind a link by name. An exact match wins ("Uptime
 * Kuma" matches "uptime-kuma"); otherwise a container whose name contains the
 * link's name ("home-app-sonarr-1"), but only when exactly one does, so a link
 * is never shown another container's usage.
 */
export const findContainerStats = (linkName: string | null | undefined, stats: Array<IStatModel>): IStatModel | null => {
    const name = normalise(linkName);

    if (name.length < 3) {
        return null;
    }

    const exact = stats.find((stat) => normalise(stat.name) === name);
    if (exact) {
        return exact;
    }

    const partial = stats.filter((stat) => normalise(stat.name).includes(name));
    return partial.length === 1 ? partial[0] : null;
};

/** Stored as a link's container for a link that is not a docker container. */
export const NO_CONTAINER = '__none__';

/**
 * Finds the container behind a link: the one picked for it in the edit form,
 * none for a link marked as not a container, otherwise one matched by name.
 */
export const resolveContainerStats = (
    link: { name: string | null | undefined; containerName?: string | null } | null | undefined,
    stats: Array<IStatModel>
): IStatModel | null => {
    const chosen = link?.containerName?.trim();

    if (chosen === NO_CONTAINER) {
        return null;
    }

    if (chosen) {
        return stats.find((stat) => stat.name.toLowerCase() === chosen.toLowerCase()) ?? null;
    }

    return findContainerStats(link?.name, stats);
};

export const formatBytes = (bytes: number): string => {
    if (!Number.isFinite(bytes) || bytes <= 0) {
        return '0 MB';
    }

    const megabytes = bytes / 1048576;
    if (megabytes >= 1024) {
        return `${Math.round((megabytes / 1024) * 10) / 10} GB`;
    }

    return `${Math.round(megabytes)} MB`;
};

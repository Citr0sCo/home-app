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

/**
 * Swarm used to show up by task container name ("sonarr_sonarr.1.k3j…"),
 * which changes on every redeploy; the docker proxies report the service
 * ("sonarr_sonarr"), so a saved task name still finds its service.
 */
const SWARM_TASK_SUFFIX = /\.\d+\.[a-z0-9]{25}$/i;

const sameContainer = (stat: IStatModel, chosen: string): boolean => {
    const name = stat.name.toLowerCase();
    const wanted = chosen.toLowerCase();
    return name === wanted || name === wanted.replace(SWARM_TASK_SUFFIX, '');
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
        return stats.find((stat) => sameContainer(stat, chosen)) ?? null;
    }

    return findContainerStats(link?.name, stats);
};

/**
 * Containers already showing on some link (picked for it, or matched by its
 * name), other than the given link, so the dropdown can leave them out.
 */
export const assignedContainerNames = (
    links: Array<{ identifier: string | null; name: string; containerName?: string | null }>,
    stats: Array<IStatModel>,
    exceptIdentifier: string | null
): Set<string> => new Set(links
    .filter((link) => link.identifier !== exceptIdentifier)
    .map((link) => resolveContainerStats(link, stats)?.name.toLowerCase())
    .filter((name): name is string => !!name));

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

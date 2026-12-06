import { IStatModel } from '../services/stats-service/types/stat-model.type';

const normalise = (value: string | null | undefined): string =>
    (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Saved as a link's container to show the total of a whole stack. */
export const STACK_PREFIX = 'stack:';

/**
 * One entry per stack, adding up the CPU and memory of every container in it
 * on every node. Memory is shown against the largest host's memory.
 */
export const stackStats = (stats: Array<IStatModel>): Array<IStatModel> => {
    const stacks = new Map<string, Array<IStatModel>>();

    for (const stat of stats) {
        if (stat.stack && !stat.members) {
            const key = stat.stack.toLowerCase();
            stacks.set(key, [...(stacks.get(key) ?? []), stat]);
        }
    }

    return [...stacks.values()].map((members) => {
        const used = members.reduce((total, member) => total + (member.memoryUsage.used ?? 0), 0);
        const total = Math.max(0, ...members.map((member) => member.memoryUsage.total ?? 0));

        return {
            name: `${STACK_PREFIX}${members[0].stack}`,
            stack: members[0].stack,
            members: members.map((member) => member.name).sort((left, right) => left.localeCompare(right)),
            nodes: [...new Set(members.flatMap((member) => member.nodes ?? []))].sort(),
            cpuUsage: {
                percentage: Math.round(members.reduce((sum, member) => sum + (member.cpuUsage.percentage ?? 0), 0) * 100) / 100,
                total: 0,
                used: 0
            },
            memoryUsage: { percentage: total > 0 ? Math.round((used / total) * 10000) / 100 : 0, total, used },
            diskUsage: { percentage: 0, total: 0, used: 0 }
        };
    });
};

/**
 * Finds the container behind a link by name. An exact container match wins
 * ("Uptime Kuma" matches "uptime-kuma"), then a stack of that name ("Immich"
 * adds up immich_server, immich_redis and the rest), then a container whose
 * name contains the link's name ("home-app-sonarr-1"), but only when exactly
 * one does, so a link is never shown another container's usage.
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

    const stack = stackStats(stats).find((stat) => normalise(stat.stack) === name);
    if (stack) {
        // A stack of one container is just that container.
        return stack.members!.length === 1 ? stats.find((stat) => stat.name === stack.members![0]) ?? stack : stack;
    }

    const partial = stats.filter((stat) => normalise(stat.name).includes(name));
    return partial.length === 1 ? partial[0] : null;
};

/** The containers a choice covers: a stack's members, or the container itself. */
export const coveredContainers = (stat: IStatModel): Array<string> =>
    (stat.members ?? [stat.name]).map((name) => name.toLowerCase());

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

    if (chosen?.toLowerCase().startsWith(STACK_PREFIX)) {
        return stackStats(stats).find((stack) => stack.name.toLowerCase() === chosen.toLowerCase()) ?? null;
    }

    if (chosen) {
        return stats.find((stat) => sameContainer(stat, chosen)) ?? null;
    }

    return findContainerStats(link?.name, stats);
};

/**
 * Containers already showing on some link other than the given one (picked
 * for it, matched by its name, or part of a stack it shows), so the dropdown
 * can leave out anything that would count them twice.
 */
export const assignedContainerNames = (
    links: Array<{ identifier: string | null; name: string; containerName?: string | null }>,
    stats: Array<IStatModel>,
    exceptIdentifier: string | null
): Set<string> => new Set(links
    .filter((link) => link.identifier !== exceptIdentifier)
    .map((link) => resolveContainerStats(link, stats))
    .filter((stat): stat is IStatModel => stat !== null)
    .flatMap(coveredContainers));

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

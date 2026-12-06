import { assignedContainerNames, displayName, findContainerStats, formatBytes, NO_CONTAINER, resolveContainerStats, stackStats } from './container-stats';
import { IStatModel } from '../services/stats-service/types/stat-model.type';

const stat = (name: string): IStatModel => ({
    name,
    cpuUsage: { percentage: 1, total: 0, used: 0 },
    memoryUsage: { percentage: 1, total: 0, used: 0 },
    diskUsage: { percentage: 1, total: 0, used: 0 }
});

describe('findContainerStats', () => {
    const stats = [stat('sonarr'), stat('sonarr-4k'), stat('uptime-kuma'), stat('home-app-radarr-1'), stat('pihole')];

    it('matches names ignoring case, spaces and punctuation', () => {
        expect(findContainerStats('Uptime Kuma', stats)?.name).toBe('uptime-kuma');
        expect(findContainerStats('Pi-hole', stats)?.name).toBe('pihole');
    });

    it('prefers an exact match over containers that contain the name', () => {
        expect(findContainerStats('Sonarr', stats)?.name).toBe('sonarr');
    });

    it('falls back to the only container that contains the name', () => {
        expect(findContainerStats('Radarr', stats)?.name).toBe('home-app-radarr-1');
    });

    it('shows nothing when the match is ambiguous, missing or too short', () => {
        expect(findContainerStats('arr', [stat('sonarr-a'), stat('radarr-b')])).toBeNull();
        expect(findContainerStats('Grafana', stats)).toBeNull();
        expect(findContainerStats('Pi', stats)).toBeNull();
        expect(findContainerStats(null, stats)).toBeNull();
    });
});

describe('resolveContainerStats', () => {
    const stats = [stat('sonarr'), stat('immich_server'), stat('immich_machine_learning')];

    it('uses the container picked for the link over matching by name', () => {
        expect(resolveContainerStats({ name: 'Immich', containerName: 'immich_server' }, stats)?.name).toBe('immich_server');
        expect(resolveContainerStats({ name: 'Sonarr', containerName: 'IMMICH_SERVER' }, stats)?.name).toBe('immich_server');
    });

    it('shows nothing for a link marked as not a container', () => {
        expect(resolveContainerStats({ name: 'Sonarr', containerName: NO_CONTAINER }, stats)).toBeNull();
    });

    it('finds the service for a swarm task name saved before the docker proxies were used', () => {
        const swarm = [stat('sonarr_sonarr')];

        expect(resolveContainerStats({ name: 'Sonarr', containerName: 'sonarr_sonarr.1.k3j9x0abcdefghijklmnopqrs' }, swarm)?.name).toBe('sonarr_sonarr');
    });

    it('shows nothing while the picked container is not running', () => {
        expect(resolveContainerStats({ name: 'Sonarr', containerName: 'grafana' }, stats)).toBeNull();
    });

    it('matches by name when no container is picked', () => {
        expect(resolveContainerStats({ name: 'Sonarr', containerName: null }, stats)?.name).toBe('sonarr');
        expect(resolveContainerStats({ name: 'Sonarr', containerName: '' }, stats)?.name).toBe('sonarr');
        expect(resolveContainerStats({ name: 'Immich' }, stats)).toBeNull();
    });
});

describe('assignedContainerNames', () => {
    const stats = [stat('sonarr_sonarr'), stat('immich_server'), stat('immich_redis')];

    it('collects containers picked for or matched by other links', () => {
        const links = [
            { identifier: 'a', name: 'Sonarr', containerName: null },
            { identifier: 'b', name: 'Immich', containerName: 'immich_server' },
            { identifier: 'c', name: 'Google', containerName: NO_CONTAINER },
            { identifier: 'd', name: 'Redis', containerName: 'immich_redis' }
        ];

        expect([...assignedContainerNames(links, stats, 'd')].sort()).toEqual(['immich_server', 'sonarr_sonarr']);
    });
});

describe('stacks', () => {
    const member = (name: string, stack: string, node: string, cpu: number, memory: number, total: number): IStatModel => ({
        name,
        stack,
        nodes: [node],
        cpuUsage: { percentage: cpu, total: 0, used: 0 },
        memoryUsage: { percentage: 0, total, used: memory },
        diskUsage: { percentage: 0, total: 0, used: 0 }
    });
    const gigabyte = 1073741824;
    const stats = [
        member('immich_server', 'immich', 'docker-swarm-01', 2.5, 0.5 * gigabyte, 16 * gigabyte),
        member('immich_redis', 'immich', 'docker-swarm-02', 0.25, 0.25 * gigabyte, 16 * gigabyte),
        member('sonarr_sonarr', 'sonarr', 'docker-swarm-02', 1, 0.5 * gigabyte, 16 * gigabyte),
        member('uptime-kuma', 'uptime-kuma', 'docker-swarm-01', 1, 0.1 * gigabyte, 16 * gigabyte)
    ];

    it('adds up the CPU and memory of every container in a stack, on every node', () => {
        const immich = stackStats(stats).find((stack) => stack.stack === 'immich')!;

        expect(immich.name).toBe('stack:immich');
        expect(immich.members).toEqual(['immich_redis', 'immich_server']);
        expect(immich.nodes).toEqual(['docker-swarm-01', 'docker-swarm-02']);
        expect(immich.cpuUsage.percentage).toBe(2.75);
        expect(immich.memoryUsage.used).toBe(0.75 * gigabyte);
        expect(immich.memoryUsage.percentage).toBe(4.69);
    });

    it('matches a link to a stack of its name when no container has that name', () => {
        expect(findContainerStats('Immich', stats)?.name).toBe('stack:immich');
        expect(findContainerStats('Sonarr', stats)?.name).toBe('sonarr_sonarr');
        expect(findContainerStats('Uptime Kuma', stats)?.name).toBe('uptime-kuma');
    });

    it('finds the stack picked for a link', () => {
        expect(resolveContainerStats({ name: 'Photos', containerName: 'stack:immich' }, stats)?.members).toEqual(['immich_redis', 'immich_server']);
        expect(resolveContainerStats({ name: 'Photos', containerName: 'stack:gone' }, stats)).toBeNull();
    });

    it('counts every container of a stack shown on another link as assigned', () => {
        const links = [{ identifier: 'a', name: 'Photos', containerName: 'stack:immich' }];

        expect([...assignedContainerNames(links, stats, null)].sort()).toEqual(['immich_redis', 'immich_server']);
    });
});

describe('containers on more than one machine', () => {
    const standalone = (name: string, stack: string | null, machine: string): IStatModel => ({
        ...stat(`${name}@${machine}`),
        stack: stack ? `${stack}@${machine}` : null,
        nodes: [machine]
    });
    const stats = [
        standalone('beszel-agent', 'beszel-agent', 'docker-local'),
        standalone('beszel-agent', 'beszel-agent', 'open-hands'),
        standalone('qbittorrent', 'gluetun', 'docker-local'),
        standalone('gluetun', 'gluetun', 'docker-local'),
        { ...stat('beszel-agent_beszel-agent-01'), stack: 'beszel-agent', nodes: ['docker-swarm-01'] }
    ];

    it('shows names without the machine', () => {
        expect(displayName('beszel-agent@docker-local')).toBe('beszel-agent');
        expect(displayName('sonarr_sonarr')).toBe('sonarr_sonarr');
        expect(displayName(null)).toBe('');
    });

    it('matches by name only when one machine has it', () => {
        expect(findContainerStats('qBittorrent', stats)?.name).toBe('qbittorrent@docker-local');
        expect(findContainerStats('Beszel Agent', stats)).toBeNull();
    });

    it('keeps a compose stack per machine, apart from a swarm stack of the same name', () => {
        expect(stackStats(stats).map((stack) => `${stack.name}: ${stack.members!.join(', ')}`).sort()).toEqual([
            'stack:beszel-agent: beszel-agent_beszel-agent-01',
            'stack:beszel-agent@docker-local: beszel-agent@docker-local',
            'stack:beszel-agent@open-hands: beszel-agent@open-hands',
            'stack:gluetun@docker-local: gluetun@docker-local, qbittorrent@docker-local'
        ]);
        expect(findContainerStats('Gluetun', stats)?.name).toBe('gluetun@docker-local');
    });

    it('still finds a container saved before machines were part of its name, if only one machine has it', () => {
        expect(resolveContainerStats({ name: 'Torrents', containerName: 'qbittorrent' }, stats)?.name).toBe('qbittorrent@docker-local');
        expect(resolveContainerStats({ name: 'Agent', containerName: 'beszel-agent' }, stats)).toBeNull();
        expect(resolveContainerStats({ name: 'VPN', containerName: 'stack:gluetun' }, stats)?.members).toEqual(['gluetun@docker-local', 'qbittorrent@docker-local']);
    });
});

describe('formatBytes', () => {
    it('shows megabytes below a gigabyte and gigabytes above', () => {
        expect(formatBytes(412 * 1048576)).toBe('412 MB');
        expect(formatBytes(1.5 * 1024 * 1048576)).toBe('1.5 GB');
        expect(formatBytes(0)).toBe('0 MB');
    });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LinkRepository } from '../../services/link-service/link.repository';
import { LinkService } from '../../services/link-service/link.service';
import { PendingRequestCancellationService } from '../../services/pending-request-cancellation.service';
import { ILink } from '../../services/link-service/types/link.type';
import { CustomLinkComponent } from './custom-link.component';
import { WebSocketKey } from '../../services/websocket-service/types/web-socket.key';
import { signal } from '@angular/core';
import { IStatModel } from '../../services/stats-service/types/stat-model.type';
import { IColumn } from '../../services/link-service/types/column.type';
import { NO_CONTAINER } from '../../core/container-stats';

describe('CustomLinkComponent', () => {
    let linkService: LinkService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                LinkService,
                LinkRepository,
                PendingRequestCancellationService,
                provideHttpClient(),
                provideHttpClientTesting()
            ]
        });

        linkService = TestBed.inject(LinkService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        http.verify();
        TestBed.resetTestingModule();
        vi.unstubAllGlobals();
    });

    const createComponent = (identifier: string, url: string): CustomLinkComponent => {
        const component = new CustomLinkComponent(
            linkService,
            TestBed.inject(PendingRequestCancellationService)
        );
        component.item = { identifier, url, lastClickedAt: null } as ILink;
        return component;
    };

    it('records the click in the background without blocking navigation', () => {
        const identifier = 'a3e832d1-1507-4abc-aebc-9d9bf640f001';
        const fetchMock = vi.fn().mockReturnValue(new Promise(() => undefined));
        vi.stubGlobal('fetch', fetchMock);
        const cancelAll = vi.spyOn(TestBed.inject(PendingRequestCancellationService), 'cancelAll');

        const component = createComponent(identifier, 'https://example.com');
        const event = { button: 0, preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as MouseEvent;

        component.recordClick(event);

        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(event.stopPropagation).toHaveBeenCalledOnce();
        expect(component.item!.lastClickedAt).toEqual(expect.any(String));
        expect(fetchMock).toHaveBeenCalledWith(
            expect.stringMatching(new RegExp(`/api/links/${identifier}/click$`)),
            { method: 'POST', keepalive: true }
        );
        expect(cancelAll).toHaveBeenCalledOnce();
    });

    it('keeps dashboard requests running when the link opens in a new tab', () => {
        vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => undefined)));
        const cancelAll = vi.spyOn(TestBed.inject(PendingRequestCancellationService), 'cancelAll');

        const component = createComponent('a3e832d1-1507-4abc-aebc-9d9bf640f001', 'https://example.com');
        const event = { button: 0, metaKey: true, preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as MouseEvent;

        component.recordClick(event);

        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(cancelAll).not.toHaveBeenCalled();
    });

    it('names the feed behind the widget shown for the link', () => {
        const component = createComponent('a3e832d1-1507-4abc-aebc-9d9bf640f001', 'https://example.com');
        const keyFor = (name: string): WebSocketKey | null => {
            component.item = { ...component.item!, name } as ILink;
            return component.widgetKey();
        };

        expect(keyFor('Sonarr')).toBe(WebSocketKey.SonarrActivity);
        expect(keyFor('Pihole Primary')).toBe(WebSocketKey.PiHoleActivity);
        expect(keyFor('qBittorrent')).toBe(WebSocketKey.QBitTorrentStats);
        expect(keyFor('NZBGet')).toBe(WebSocketKey.NzbGetStats);
        expect(keyFor('Soulseek')).toBe(WebSocketKey.SoulseekStats);
        expect(keyFor('slskd')).toBe(WebSocketKey.SoulseekStats);
        expect(keyFor('Uptime Kuma')).toBe(WebSocketKey.UptimeKumaActivity);
        expect(keyFor('Sonarr 4K')).toBeNull();
        expect(keyFor('Grafana')).toBeNull();
    });

    it('shows the CPU and memory of the container matching the link', () => {
        const component = createComponent('a3e832d1-1507-4abc-aebc-9d9bf640f001', 'https://example.com');
        component.item = { ...component.item!, name: 'Sonarr' } as ILink;
        component.stats = signal<Array<IStatModel>>([{
            name: 'sonarr',
            cpuUsage: { percentage: 3.4, total: 0, used: 0 },
            memoryUsage: { percentage: 2.5, total: 0, used: 412 * 1048576 },
            diskUsage: { percentage: 40, total: 0, used: 0 }
        }]);

        const usage = component.containerStats()!;

        expect(component.formatUsage(usage)).toBe('3% · 412 MB');
        expect(component.isUsageHigh(usage)).toBe(false);
        expect(component.isUsageHigh({ ...usage, cpuUsage: { ...usage.cpuUsage, percentage: 85 } })).toBe(true);
    });

    describe('container choice', () => {
        const usage = (name: string): IStatModel => ({
            name,
            cpuUsage: { percentage: 1, total: 0, used: 0 },
            memoryUsage: { percentage: 1, total: 0, used: 0 },
            diskUsage: { percentage: 1, total: 0, used: 0 }
        });

        const createWithStats = (name: string, containerName: string | null): CustomLinkComponent => {
            const component = createComponent('a3e832d1-1507-4abc-aebc-9d9bf640f001', 'https://example.com');
            component.item = { ...component.item!, name, containerName } as ILink;
            component.stats = signal<Array<IStatModel>>([usage('sonarr'), usage('immich_server'), usage('immich_redis')]);
            return component;
        };

        const names = (component: CustomLinkComponent): Array<string> => component.containerOptions().map((option) => option.name);

        it('lists the running containers, keeping a saved one that is not running', () => {
            const component = createWithStats('Grafana', 'grafana');

            expect(names(component)).toEqual(['grafana', 'immich_redis', 'immich_server', 'sonarr']);
            expect(component.containerOptions()[0].label).toBe('grafana (not running)');
            expect(names(createWithStats('Sonarr', NO_CONTAINER))).toEqual(['immich_redis', 'immich_server', 'sonarr']);
        });

        it('labels each container with the nodes running it', () => {
            const component = createWithStats('Grafana', null);
            component.stats = signal<Array<IStatModel>>([{ ...usage('sonarr_sonarr'), nodes: ['docker-swarm-02'] }]);

            expect(component.containerOptions()).toEqual([{ name: 'sonarr_sonarr', label: 'sonarr_sonarr · docker-swarm-02', group: 'container' }]);
        });

        it('leaves out containers other links already show', () => {
            const component = createWithStats('Immich', 'immich_server');
            linkService.trackColumns(signal<Array<IColumn>>([{
                identifier: 'column-id',
                links: [
                    component.item!,
                    { identifier: 'sonarr-link', name: 'Sonarr', containerName: null } as ILink
                ],
                folders: [{ links: [{ identifier: 'redis-link', name: 'Redis', containerName: 'immich_redis' } as ILink] }]
            } as unknown as IColumn]));

            // Sonarr matches by name and Redis was picked; this link's own choice stays.
            expect(names(component)).toEqual(['immich_server']);
        });

        describe('stacks', () => {
            const member = (name: string, stack: string, node: string): IStatModel => ({ ...usage(name), stack, nodes: [node] });
            const immich = [
                member('immich_server', 'immich', 'docker-swarm-01'),
                member('immich_redis', 'immich', 'docker-swarm-02'),
                member('immich_machine_learning', 'immich', 'docker-swarm-01'),
                member('sonarr_sonarr', 'sonarr', 'docker-swarm-02')
            ];

            const withLinks = (component: CustomLinkComponent, ...links: Array<Partial<ILink>>): void => {
                linkService.trackColumns(signal<Array<IColumn>>([{
                    identifier: 'column-id',
                    links: [component.item!, ...links.map((link) => ({ name: 'Other', containerName: null, ...link } as ILink))],
                    folders: []
                } as unknown as IColumn]));
            };

            it('offers a stack of several containers with its node list, but not a stack of one', () => {
                const component = createWithStats('Grafana', null);
                component.stats = signal<Array<IStatModel>>(immich);
                withLinks(component);

                expect(component.optionsIn(component.containerOptions(), 'stack')).toEqual([{
                    name: 'stack:immich',
                    label: 'immich (3 containers) · docker-swarm-01, docker-swarm-02',
                    group: 'stack'
                }]);
            });

            it('shows the total of the stack picked for the link', () => {
                const component = createWithStats('Photos', 'stack:immich');
                component.stats = signal<Array<IStatModel>>(immich);

                const total = component.containerStats()!;
                expect(total.cpuUsage.percentage).toBe(3);
                expect(total.members).toEqual(['immich_machine_learning', 'immich_redis', 'immich_server']);
                expect(component.describeUsage(total)).toContain('Stack immich (immich_machine_learning, immich_redis, immich_server)');
            });

            it('hides a stack picked for another link, and its containers', () => {
                const component = createWithStats('Grafana', null);
                component.stats = signal<Array<IStatModel>>(immich);
                withLinks(component, { identifier: 'photos', containerName: 'stack:immich' }, { identifier: 'tv', name: 'Sonarr' });

                expect(names(component)).toEqual([]);
            });

            it('hides a stack when one of its containers is shown on another link', () => {
                const component = createWithStats('Grafana', null);
                component.stats = signal<Array<IStatModel>>(immich);
                withLinks(component, { identifier: 'redis', containerName: 'immich_redis' });

                expect(names(component)).toEqual(['immich_machine_learning', 'immich_server', 'sonarr_sonarr']);
            });

            it('names a stack picked by name as a stack', () => {
                const component = createWithStats('Immich', null);
                component.stats = signal<Array<IStatModel>>(immich);

                expect(component.automaticContainerName()).toBe('immich stack');
            });

            it('labels containers and compose stacks on one machine without the machine in the name', () => {
                const component = createWithStats('Grafana', null);
                component.stats = signal<Array<IStatModel>>([
                    { ...usage('beszel-agent@open-hands'), stack: 'beszel-agent@open-hands', nodes: ['open-hands'] },
                    { ...usage('gluetun@docker-local'), stack: 'gluetun@docker-local', nodes: ['docker-local'] },
                    { ...usage('qbittorrent@docker-local'), stack: 'gluetun@docker-local', nodes: ['docker-local'] }
                ]);
                withLinks(component);

                const labels = (group: 'stack' | 'container'): Array<string> =>
                    component.optionsIn(component.containerOptions(), group).map((option) => option.label);

                expect(labels('stack')).toEqual(['gluetun (2 containers) · docker-local']);
                expect(labels('container')).toEqual(['beszel-agent · open-hands', 'gluetun · docker-local', 'qbittorrent · docker-local']);
                expect(component.describeUsage(component.stats()[2])).toContain('Container qbittorrent on docker-local');
            });

            it('keeps the stack picked for this link', () => {
                const component = createWithStats('Photos', 'stack:immich');
                component.stats = signal<Array<IStatModel>>(immich);
                withLinks(component);

                expect(names(component)).toContain('stack:immich');
            });
        });

        it('keeps a saved swarm task name selected under its service', () => {
            const component = createWithStats('Sonarr', 'sonarr_sonarr.1.k3j9x0abcdefghijklmnopqrs');
            component.stats = signal<Array<IStatModel>>([usage('sonarr_sonarr')]);

            expect(component.containerOptions()).toEqual([
                { name: 'sonarr_sonarr.1.k3j9x0abcdefghijklmnopqrs', label: 'sonarr_sonarr', group: 'container' }
            ]);
            expect(component.containerStats()?.name).toBe('sonarr_sonarr');
        });

        it('names the container matching by name would pick', () => {
            expect(createWithStats('Sonarr', null).automaticContainerName()).toBe('sonarr');
            expect(createWithStats('Immich', null).automaticContainerName()).toBeNull();
        });

        it('shows the usage of the picked container, or none for a link that is not a container', () => {
            expect(createWithStats('Immich', 'immich_server').containerStats()?.name).toBe('immich_server');
            expect(createWithStats('Sonarr', NO_CONTAINER).containerStats()).toBeNull();
        });

        it('saves the container picked in the form', () => {
            const component = createWithStats('Immich', null);
            component.column = { identifier: 'column-id' } as IColumn;
            component.ngOnInit();
            component.form.get('containerName')!.setValue('immich_server');

            component.updateLink();

            const request = http.expectOne((req) => req.method !== 'GET');
            expect(request.request.body.Link.ContainerName).toBe('immich_server');
            request.flush({ Link: { ...request.request.body.Link } });
        });

        it('saves an empty choice as matching by name', () => {
            const component = createWithStats('Sonarr', 'sonarr');
            component.column = { identifier: 'column-id' } as IColumn;
            component.ngOnInit();
            component.form.get('containerName')!.setValue('');

            component.updateLink();

            const request = http.expectOne((req) => req.method !== 'GET');
            expect(request.request.body.Link.ContainerName).toBeNull();
            request.flush({ Link: { ...request.request.body.Link } });
        });
    });
});

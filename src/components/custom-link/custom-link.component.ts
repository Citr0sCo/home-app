import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, Signal, signal, WritableSignal } from '@angular/core';
import { ILink } from '../../services/link-service/types/link.type';
import { LinkService } from '../../services/link-service/link.service';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { IStatModel } from '../../services/stats-service/types/stat-model.type';
import { IColumn } from '../../services/link-service/types/column.type';
import { PendingRequestCancellationService } from '../../services/pending-request-cancellation.service';
import { WebSocketKey } from '../../services/websocket-service/types/web-socket.key';
import {
    assignedContainerNames,
    coveredContainers,
    displayName,
    findContainerStats,
    formatBytes,
    NO_CONTAINER,
    resolveContainerStats,
    stackStats
} from '../../core/container-stats';

export interface IContainerOption {
    name: string;
    label: string;
    group: 'stack' | 'container';
}

@Component({
    selector: 'custom-link',
    templateUrl: './custom-link.component.html',
    styleUrls: ['./custom-link.component.scss'],
    standalone: false
})
export class CustomLinkComponent implements OnInit, OnDestroy {

    public readonly noContainer: string = NO_CONTAINER;

    @Input()
    public column: IColumn | null = null;

    @Input()
    public item: ILink | null = null;

    @Input()
    public stats: Signal<Array<IStatModel>> = signal<Array<IStatModel>>(new Array<IStatModel>());

    @Input()
    public isEditModeEnabled: WritableSignal<boolean> = signal<boolean>(false);

    @Input()
    public showWidgets: WritableSignal<boolean> = signal<boolean>(false);

    public isLoadingLastAccess: WritableSignal<boolean>;

    @Output()
    public updated: EventEmitter<ILink> = new EventEmitter<ILink>();

    @Output()
    public deleted: EventEmitter<ILink> = new EventEmitter<ILink>();

    @Output()
    public statusChanged: EventEmitter<string> = new EventEmitter<string>();

    public isDeleting: WritableSignal<boolean> = signal<boolean>(false);
    public isEditing: WritableSignal<boolean> = signal<boolean>(false);
    public isLoading: WritableSignal<boolean> = signal<boolean>(false);
    public isDeleted: WritableSignal<boolean> = signal<boolean>(false);
    public logoUpdated: WritableSignal<boolean> = signal<boolean>(false);
    public successMessage: WritableSignal<string | null> = signal<string | null>(null);
    public errorMessage: WritableSignal<string | null> = signal<string | null>(null);
    public showIcon: WritableSignal<boolean> = signal<boolean>(true);

    public form: FormGroup = new FormGroup<any>({
        name: new FormControl('', Validators.required),
        url: new FormControl('', Validators.required),
        host: new FormControl('', Validators.required),
        port: new FormControl('', Validators.required),
        iconUrl: new FormControl('', Validators.required),
        containerName: new FormControl('')
    });

    private readonly _linkService: LinkService;
    private readonly _pendingRequestCancellationService: PendingRequestCancellationService;
    private readonly _destroy: Subject<void> = new Subject();

    constructor(linkService: LinkService, pendingRequestCancellationService: PendingRequestCancellationService) {
        this._linkService = linkService;
        this.isLoadingLastAccess = linkService.isLoadingLastAccess;
        this._pendingRequestCancellationService = pendingRequestCancellationService;
    }

    public ngOnInit(): void {
        this.form = new FormGroup<any>({
            name: new FormControl(this.item!.name, Validators.required),
            url: new FormControl(this.item!.url, Validators.required),
            host: new FormControl(this.item!.host, Validators.required),
            port: new FormControl(this.item!.port, Validators.required),
            iconUrl: new FormControl(this.item!.iconUrl, Validators.required),
            containerName: new FormControl(this.item!.containerName ?? '')
        });
    }

    public recordClick(event: MouseEvent): void {
        const link = this.item;
        if (!link?.identifier) {
            return;
        }

        // Let the browser follow the href natively (so Ctrl/Cmd/middle-click
        // still open a new tab) and record the click in the background.
        event.stopPropagation();
        this._linkService.recordLinkClickLocally(link);
        this._linkService.recordLinkClick(link.identifier);

        const opensInCurrentTab = event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
        if (opensInCurrentTab) {
            this._pendingRequestCancellationService.cancelAll();
        }
    }

    /** CPU and memory of the container behind this link, if it has one. */
    public containerStats(): IStatModel | null {
        return resolveContainerStats(this.item, this.stats());
    }

    /**
     * Stacks of two or more containers, then containers, from every docker
     * host. Anything another link already shows is left out, including a
     * stack one of whose containers is shown elsewhere and the containers of
     * a stack shown elsewhere, so nothing is counted twice. The choice saved
     * for this link always stays, even while it is not running.
     */
    public containerOptions(): Array<IContainerOption> {
        const stats = this.stats();
        const assigned = assignedContainerNames(this._linkService.allTrackedLinks(), stats, this.item?.identifier ?? null);
        const saved = this.item?.containerName ?? null;
        const savedStat = saved && saved !== NO_CONTAINER ? resolveContainerStats({ name: '', containerName: saved }, stats) : null;
        const isSaved = (stat: IStatModel): boolean => savedStat?.name.toLowerCase() === stat.name.toLowerCase();

        const choices = [...stackStats(stats).filter((stack) => stack.members!.length > 1), ...stats];
        if (savedStat && !choices.some(isSaved)) {
            choices.push(savedStat);
        }

        const options: Array<IContainerOption> = choices
            .filter((stat) => isSaved(stat) || !coveredContainers(stat).some((name) => assigned.has(name)))
            .map((stat) => ({
                // A saved swarm task name keeps its value so the form shows it selected.
                name: isSaved(stat) ? saved! : stat.name,
                label: this.describeChoice(stat),
                group: stat.members ? 'stack' as const : 'container' as const
            }));

        if (saved && saved !== NO_CONTAINER && !savedStat) {
            const isStack = saved.startsWith('stack:');
            const label = isStack ? `${displayName(saved.slice('stack:'.length))} stack` : displayName(saved);
            options.push({ name: saved, label: `${label} (not running)`, group: isStack ? 'stack' : 'container' });
        }

        return options.sort((left, right) => left.label.localeCompare(right.label));
    }

    public optionsIn(options: Array<IContainerOption>, group: IContainerOption['group']): Array<IContainerOption> {
        return options.filter((option) => option.group === group);
    }

    /** What matching by name would pick, shown on the automatic option ("outline stack"). */
    public automaticContainerName(): string | null {
        const match = findContainerStats(this.item?.name, this.stats());

        if (!match) {
            return null;
        }

        return match.members ? `${displayName(match.stack)} stack` : displayName(match.name);
    }

    public formatUsage(usage: IStatModel): string {
        return `${Math.round(usage.cpuUsage.percentage ?? 0)}% · ${formatBytes(usage.memoryUsage.used)}`;
    }

    public describeUsage(usage: IStatModel): string {
        const where = usage.nodes?.length ? ` on ${usage.nodes.join(', ')}` : '';
        const what = usage.members
            ? `Stack ${displayName(usage.stack)} (${usage.members.map(displayName).join(', ')})`
            : `Container ${displayName(usage.name)}`;
        return `${what}${where}: CPU ${Math.round((usage.cpuUsage.percentage ?? 0) * 10) / 10}%, ` +
            `memory ${formatBytes(usage.memoryUsage.used)} (${Math.round((usage.memoryUsage.percentage ?? 0) * 10) / 10}% of host)`;
    }

    public isUsageHigh(usage: IStatModel): boolean {
        return (usage.cpuUsage.percentage ?? 0) >= 80 || (usage.memoryUsage.percentage ?? 0) >= 50;
    }

    /**
     * The feed behind this link's widget, matching the widget the template
     * shows for the link's name.
     */
    public widgetKey(): WebSocketKey | null {
        const name = this.item?.name?.toUpperCase() ?? '';

        if (name === 'PLEX') {
            return WebSocketKey.PlexActivity;
        }
        if (name.includes('PIHOLE')) {
            return WebSocketKey.PiHoleActivity;
        }
        if (name.includes('QBITTORRENT')) {
            return WebSocketKey.QBitTorrentStats;
        }
        if (name.includes('NZBGET')) {
            return WebSocketKey.NzbGetStats;
        }
        if (name.includes('SOULSEEK') || name.includes('SLSKD')) {
            return WebSocketKey.SoulseekStats;
        }
        if (name.includes('TAUTULLI')) {
            return WebSocketKey.TautulliStats;
        }
        if (name === 'RADARR') {
            return WebSocketKey.RadarrActivity;
        }
        if (name === 'SONARR') {
            return WebSocketKey.SonarrActivity;
        }
        if (name === 'LIDARR') {
            return WebSocketKey.LidarrActivity;
        }
        if (name === 'READARR') {
            return WebSocketKey.ReadarrActivity;
        }
        if (name.includes('UPTIME KUMA')) {
            return WebSocketKey.UptimeKumaActivity;
        }

        return null;
    }

    public getLastClickedStatus(): 'never' | 'recent' | 'week' | 'month' {
        return this._linkService.getLastClickedStatus(this.item?.lastClickedAt);
    }

    public deleteLink(): void {
        this.isLoading.set(true);

        this._linkService.deleteLink(this.item!.identifier!)
            .pipe(takeUntil(this._destroy))
            .subscribe(() => {
                this.isLoading.set(false);
                this.isDeleted.set(true);
                this.deleted.emit(this.item!);
            });
    }

    public updateLink(): void {
        this.isLoading.set(true);

        this._linkService.updateLink({
            identifier: this.item!.identifier,
            containerName: this.form.get('containerName')!.value || null,
            name: this.form.get('name')!.value,
            url: this.form.get('url')!.value,
            host: this.form.get('host')!.value,
            port: this.form.get('port')!.value,
            isSecure: this.item!.isSecure,
            sortOrder: this.item!.sortOrder,
            iconUrl: this.form.get('iconUrl')!.value,
            columnId: this.column!.identifier!,
            folderId: this.item!.folderId
        })
            .pipe(takeUntil(this._destroy))
            .subscribe((link) => {
                this.isLoading.set(false);
                if (this.item) {
                    Object.assign(this.item, link);
                }
                this.successMessage.set('Successfully updated link.');
                this.updated.emit(link);
            });
    }

    public handleFileUpload(e: any): void {

        if (e.target.files.length === 0) {
            return;
        }

        this.isLoading.set(true);

        const file = e.target.files[0] as File;

        const fileReader = new FileReader();
        fileReader.readAsArrayBuffer(file);

        fileReader.onload = () => {
            const arrayBuffer = fileReader.result as ArrayBuffer;
            const blob = new Blob([arrayBuffer], { type: file.type });

            const formData = new FormData();
            formData.append('Logo', blob, file.name);

            this.showIcon.set(false);
            this._linkService.uploadLogo(this.item!.identifier!, formData)
                .pipe(takeUntil(this._destroy))
                .subscribe((logoUrl: string) => {
                    this.isLoading.set(false);
                    this.logoUpdated.set(true);
                    this.showIcon.set(true);
                    this.item!.iconUrl = logoUrl;
                });
        };
    }

    public handleIconError(): void {

        if (this.item!.iconUrl.indexOf('https://cdn.jsdelivr.net/') === -1) {
            this.item!.iconUrl = `https://cdn.jsdelivr.net/gh/selfhst/icons/png/${this.item!.name.replace(' ', '-').toLowerCase()}.png`;
            return;
        }

        this.item!.iconUrl = './assets/apps/default.png';
    }

    public ngOnDestroy(): void {
        this._destroy.next();
    }

    private describeChoice(stat: IStatModel): string {
        const name = stat.members ? `${displayName(stat.stack)} (${stat.members.length} containers)` : displayName(stat.name);
        return stat.nodes?.length ? `${name} · ${stat.nodes.join(', ')}` : name;
    }
}

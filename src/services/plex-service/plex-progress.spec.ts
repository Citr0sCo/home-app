import { estimatePlexSession, MAX_ESTIMATE_MILLISECONDS } from './plex-progress';
import { IPlexSession } from './types/plex-session.type';

const session = (overrides: Partial<IPlexSession> = {}): IPlexSession => ({
    user: 'me',
    fullTitle: 'Movie',
    state: 'playing',
    viewOffset: 60000,
    duration: 600000,
    progressPercentage: 10,
    videoTranscodeDecision: 'direct play',
    isLiveTv: false,
    ...overrides
});

describe('estimatePlexSession', () => {
    const reportedAt = 1_000_000;

    it('moves a playing session forward by the time since it was reported', () => {
        const estimate = estimatePlexSession(session(), reportedAt, reportedAt + 30000);

        expect(estimate.viewOffset).toBe(90000);
        expect(estimate.progressPercentage).toBe(15);
    });

    it('leaves paused sessions and live TV as reported', () => {
        const paused = session({ state: 'paused' });
        const live = session({ isLiveTv: true });

        expect(estimatePlexSession(paused, reportedAt, reportedAt + 30000)).toBe(paused);
        expect(estimatePlexSession(live, reportedAt, reportedAt + 30000)).toBe(live);
    });

    it('never runs past the end of the video', () => {
        const estimate = estimatePlexSession(session({ viewOffset: 590000 }), reportedAt, reportedAt + 30000);

        expect(estimate.viewOffset).toBe(600000);
        expect(estimate.progressPercentage).toBe(100);
    });

    it('stops moving when no update has arrived for a while', () => {
        const estimate = estimatePlexSession(session(), reportedAt, reportedAt + 10 * 60 * 1000);

        expect(estimate.viewOffset).toBe(60000 + MAX_ESTIMATE_MILLISECONDS);
    });

    it('does not move backwards when the browser clock is behind the server', () => {
        const estimate = estimatePlexSession(session(), reportedAt, reportedAt - 5000);

        expect(estimate.viewOffset).toBe(60000);
    });
});

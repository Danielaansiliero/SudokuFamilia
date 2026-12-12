import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalDataProvider } from './localProvider';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe('LocalDataProvider', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('registers family users automatically, validates PIN, saves scores and chat', async () => {
    const provider = new LocalDataProvider();

    const before = await provider.listFamilyMembers();
    expect(before.members).toHaveLength(0);

    const luiza = await provider.registerPlayer({
      nickname: 'Luiza',
      avatar: '💗',
      pin: '1234',
      theme: 'rose',
    });
    expect(luiza.familyCode).toBe('FAMILIA');

    const papai = await provider.registerPlayer({
      nickname: 'Papai',
      avatar: '🦊',
      pin: '4321',
      theme: 'ocean',
    });

    const after = await provider.listFamilyMembers();
    expect(after.members).toHaveLength(2);

    await expect(
      provider.loginPlayer({ playerId: papai.id, pin: '0000' })
    ).rejects.toThrow('PIN incorreto.');

    const logged = await provider.loginPlayer({
      playerId: papai.id,
      pin: '4321',
    });
    expect(logged.nickname).toBe('Papai');

    await provider.submitScore({
      familyId: luiza.familyId,
      playerId: luiza.id,
      playerNickname: luiza.nickname,
      playerAvatar: luiza.avatar,
      mode: 'daily',
      difficulty: 'medium',
      dailyDate: '2026-12-12',
      seconds: 210,
      errors: 1,
      hintsUsed: 0,
      points: 350,
    });

    const scores = await provider.getScores(luiza.familyId);
    expect(scores).toHaveLength(1);
    expect(scores[0].points).toBe(350);

    const msg = await provider.sendMessage({
      familyId: luiza.familyId,
      playerId: papai.id,
      playerNickname: papai.nickname,
      playerAvatar: papai.avatar,
      kind: 'text',
      text: 'Parabéns, Luiza!',
    });

    await provider.toggleReaction(msg.id, luiza.id, '❤️');
    const messages = await provider.getMessages(luiza.familyId);
    const last = messages[messages.length - 1];
    expect(last.reactions['❤️']).toEqual([luiza.id]);
  });
});

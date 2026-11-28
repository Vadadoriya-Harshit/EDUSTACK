require('./setup');
const { Room, REACTIONS } = require('../src/utils/liveRoom');

const U = (n, role = 'student') => ({ _id: n, fullName: n, role });
const mk = (max = 3) => { const r = new Room({ roomId: 'R', courseId: 'c', liveId: 'l', maxParticipants: max }); r.join('h', U('Host', 'instructor'), { isHost: true }); r.join('s1', U('Ana')); r.join('s2', U('Bob')); return r; };

describe('live room permissions', () => {
  test('capacity: students are refused when full but the host can always join', () => {
    const r = mk(3);
    expect(r.join('s3', U('Cy')).reason).toBe('full');
    const r2 = new Room({ roomId: 'x', maxParticipants: 1 }); r2.join('a', U('A'));
    expect(r2.join('h', U('H', 'instructor'), { isHost: true }).ok).toBe(true);
  });
  test('the same person joining twice replaces the old connection', () => {
    const r = mk(); const x = r.join('s1b', U('Ana'));
    expect(x.ok && !r.get('s1') && x.events.some((e) => e.name === 'live:replaced')).toBe(true);
  });
  test('only hosts can mute, turn cameras off, remove or ask to unmute', () => {
    const r = mk(); r.setMedia('s1', { mic: true, cam: true });
    expect(r.hostMute('s2', 's1').reason).toBe('not-host');
    expect(r.hostMute('h', 's1').ok).toBe(true); expect(r.get('s1').mic).toBe(false);
    expect(r.hostCamOff('h', 's1').events.some((e) => e.name === 'live:force-cam-off')).toBe(true);
    expect(r.askUnmute('h', 's1').events[0].name).toBe('live:unmute-request');
    expect(r.kick('h', 's1').events.some((e) => e.name === 'live:kicked')).toBe(true);
  });
  test('a co-host cannot target the host', () => {
    const r = mk(); r.promote('h', 's2');
    expect(r.hostMute('s2', 'h').reason).toBe('cannot-target-host');
    expect(r.kick('s2', 'h').reason).toBe('cannot-target-host');
  });
  test('mute-all with lock stops students from unmuting, hosts are exempt', () => {
    const r = mk(); r.setMedia('s1', { mic: true });
    r.muteAll('h', { lock: true });
    const t = r.setMedia('s1', { mic: true });
    expect(t.reason).toBe('mic-locked'); expect(t.events[0].name).toBe('live:force-mute');
    expect(r.setMedia('h', { mic: true }).ok).toBe(true);
  });
  test('screen share: host-only by default, one sharer at a time, host can take over', () => {
    const r = mk();
    expect(r.startShare('s1').reason).toBe('share-not-allowed');
    r.setSettings('h', { share: 'all' });
    expect(r.startShare('s1').ok).toBe(true);
    expect(r.startShare('s2').reason).toBe('someone-sharing');
    const t = r.startShare('h');
    expect(t.ok && t.events.some((e) => e.name === 'live:force-stop-share' && e.to === 's1')).toBe(true);
    r.stopShare('h'); r.startShare('s1');
    expect(r.setSettings('h', { share: 'host' }).events.some((e) => e.name === 'live:share-stopped')).toBe(true);
  });
  test('hands: students lower their own, only hosts lower others', () => {
    const r = mk(); r.raiseHand('s1');
    expect(r.lowerHand('s2', 's1').reason).toBe('not-host');
    expect(r.lowerAllHands('h').events.length).toBe(1);
  });
  test('chat can be disabled for students; emoji is whitelisted and rate-limited', () => {
    const r = mk();
    expect(r.addChat('s1', 'hi').ok).toBe(true);
    r.setSettings('h', { chat: false });
    expect(r.addChat('s1', 'x').reason).toBe('chat-disabled'); expect(r.addChat('h', 'host').ok).toBe(true);
    expect(REACTIONS).toContain('🎉'); expect(r.react('s1', '<script>').reason).toBe('bad-emoji');
    r.react('s1', '👍'); r.react('s1', '👍'); r.react('s1', '👍');
    expect(r.react('s1', '👍').reason).toBe('slow-down');
  });
  test('captions become a transcript; only the host ends the class', () => {
    const r = mk(); r.addCaption('h', 'Welcome to gradient descent');
    expect(r.transcriptText()).toMatch(/Host: Welcome/);
    expect(r.end('s1').reason).toBe('not-host');
    expect(r.end('h').ok).toBe(true); expect(r.join('z', U('Z')).reason).toBe('ended');
  });
});

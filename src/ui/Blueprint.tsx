import type { Game } from '../game/engine';
export function Blueprint({ back }: { game: Game; back: () => void; play: () => void }) {
  return <button type="button" onClick={back}>Back</button>;
}

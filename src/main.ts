import { LabScene } from './games/lab/LabScene';
import Phaser from 'phaser';
import { BarrelsScene } from './games/action/BarrelsScene';
import { BuoysScene } from './games/action/BuoysScene';
import { GullsScene } from './games/action/GullsScene';
import { ChessScene } from './games/chess/ChessScene';
import { CourseScene } from './games/course/CourseScene';
import { HoldScene } from './games/hold/HoldScene';
import { NoteScene } from './games/note/NoteScene';
import { PuzzleScene } from './games/puzzle/PuzzleScene';
import { ParcelScene } from './games/parcel/ParcelScene';
import { RaceScene } from './games/race/RaceScene';
import { FlightScene } from './games/flight/FlightScene';
import { SnakeScene } from './games/snake/SnakeScene';
import { LogbookScene } from './games/logbook/LogbookScene';
import { AnchorScene } from './games/anchor/AnchorScene';
import { GalleyScene } from './games/galley/GalleyScene';
import { MapPuzzleScene } from './games/mappuzzle/MapPuzzleScene';
import { ShipyardScene } from './games/shipyard/ShipyardScene';
import { CrewScene } from './games/crew/CrewScene';
import { RangeScene } from './games/range/RangeScene';
import { TorpedoScene } from './games/torpedo/TorpedoScene';
import { FeelingsScene } from './games/feelings/FeelingsScene';
import { ShopScene } from './games/shop/ShopScene';
import { CabinScene } from './games/shop/CabinScene';
import { JamScene } from './games/jam/JamScene';
import { MachineScene } from './games/machine/MachineScene';
import { CabinsScene } from './games/cabins/CabinsScene';
import { BootScene } from './scenes/BootScene';
import { HarborScene } from './scenes/HarborScene';
import { IslandScene } from './scenes/IslandScene';
import { MapScene } from './scenes/MapScene';
import { NightScene } from './scenes/NightScene';
import { StoryScene } from './scenes/StoryScene';
import { LockScene } from './scenes/LockScene';
import { WordStatsScene } from './scenes/WordStatsScene';
import { MenuScene } from './scenes/MenuScene';
import { analytics, startAppTracking } from './core/analytics';
import { voice } from './core/audio';
import { setupFullscreen } from './core/fullscreen';
import { setupPadControls } from './core/input/pad';
import { BUILD, startOffline } from './core/offline';
import { COLORS, H, W } from './scenes/ui';
import { installStamps } from './core/sync/stamps';
import { touchSitting } from './core/playTime';
import { DailyScene } from './scenes/DailyScene';

// Before anything is saved: stamp every write so sync knows which device has the newer progress.
installStamps();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: COLORS.night,
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, MenuScene, HarborScene, MapScene, IslandScene, CourseScene, NoteScene, HoldScene, ChessScene, PuzzleScene, BarrelsScene, GullsScene, BuoysScene, NightScene, StoryScene, LockScene, SnakeScene, ParcelScene, RaceScene, FlightScene, LogbookScene, AnchorScene, GalleyScene, MapPuzzleScene, ShipyardScene, CrewScene, JamScene, MachineScene, CabinsScene, RangeScene, TorpedoScene, FeelingsScene, WordStatsScene, DailyScene, ShopScene, CabinScene, LabScene],
});

// Offline copy of the game and updates (docs/offline.md). A downloaded new version switches on
// only at a safe moment: at launch, or in the main menu after a long break (never mid-game).
startOffline({ canReloadNow: () => game.scene.isActive('Menu') && !document.querySelector('.pd') });

setupFullscreen();
// Mobile browser chrome and rotation can move the letterboxed canvas without
// changing the game resolution. Refresh its real DOM bounds, not just its size.
const refreshBounds = () => requestAnimationFrame(() => game.scale.updateBounds());
window.addEventListener('resize', refreshBounds);
window.visualViewport?.addEventListener('resize', refreshBounds);
window.visualViewport?.addEventListener('scroll', refreshBounds);
screen.orientation?.addEventListener('change', refreshBounds);
// Gamepad (USB or Bluetooth, e.g. a laptop on a projector) and TV remote, for every scene.
setupPadControls(game);

// Event log for the parent dashboard (local only). A line said by the browser voice
// instead of a recorded clip is logged once per clip, to find gaps in the voice-over.
startAppTracking(BUILD);
// Play time without a break, for the soft finish (core/playTime.ts): only the child's play counts.
const NOT_PLAY = new Set(['app', 'menu', 'parent']);
analytics.onEvent((e) => {
  if (!NOT_PLAY.has(e.game)) touchSitting(e.ts);
});
const fellBack = new Set<string>();
voice.onFallback = (clip, reason) => {
  if (fellBack.has(clip)) return;
  fellBack.add(clip);
  analytics.log('app', 'voice.fallback', { clip, reason });
};

// Dev-only handle for automated play-through tests.
if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;

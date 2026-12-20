// Prints every Russian clip text as JSON [[id, text], …] for tools/stress_check.py.
import { allClips } from '../src/core/phrases';
import { allNoteTexts } from '../src/games/note/generator';
import { allPuzzleTexts } from '../src/games/puzzle/generator';

const out: [string, string][] = [];
for (const [id, text] of allClips([...allNoteTexts(), ...allPuzzleTexts()])) if (!id.startsWith('en.')) out.push([id, text]);
console.log(JSON.stringify(out));

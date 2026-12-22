import { ERRANDS, type ErrandId } from '@/content/errands';
import { RIVALS } from '@/content/rivals';
import { OUTFITS } from '@/content/outfits';
import { BATS, BOOTS, GLOVES } from '@/content/shop';
import type { TownsfolkId, Townsperson } from '@/content/town';
import type { Engine } from '@/engine/Engine';
import type { SaveData } from '@/state/save';
import { game, say, updateSave, type DialogOption } from '@/state/store';
import type { ErrandRunner } from './ErrandRunner';

const later = (label = 'Not now'): DialogOption => ({ label, quiet: true });

export function talkTo(person: Townsperson, engine: Engine, errands: ErrandRunner) {
  if (errands.busy && person.id !== 'ivy' && person.id !== 'vera') return say(person.name, person.id === 'nell' ? 'Finish that errand first. The pitch isn’t going anywhere.' : 'You look busy. Come back when you’re done.');
  const talks: Partial<Record<TownsfolkId, () => void>> = { nell: () => captain(person, engine), ivy: () => shop(person, engine), vera: () => outfitter(person, engine) };
  const talk = talks[person.id];
  if (talk) return talk();
  const id = (Object.keys(ERRANDS) as ErrandId[]).find((e) => ERRANDS[e].giver === person.id)!;
  const errand = ERRANDS[id];
  const done = game().save.errands.includes(id);
  if (done && !errand.again) return say(person.name, errand.settled ?? errand.done);
  say(person.name, done ? errand.again! : errand.ask, [{ label: errand.accept, onPick: () => errands.start(id) }, later()]);
}

function captain({ name }: Townsperson, engine: Engine) {
  const { save } = game();
  const practise: DialogOption = { label: 'Net practice', onPick: () => engine.playMatch('practice') };
  if (!save.practised) {
    const text = save.metNell
      ? 'Ready for the nets? Six balls, and I want twelve runs from you.'
      : 'You made it! Saltwick is one player short, and if we don’t win the Tide Cup the Grand Hotel turns our ground into tennis courts. Show me what you’ve got: six balls, twelve runs.';
    updateSave({ metNell: true });
    return say(name, text, [{ ...practise, label: 'Start net practice' }, later('Not yet')]);
  }
  const rival = RIVALS[save.beaten];
  if (!rival) {
    const friendlies = [RIVALS.length - 1, 2, 0].map((i) => ({ label: RIVALS[i]!.name, onPick: () => engine.playMatch(i) }));
    return say(name, 'Champions! The ground is ours. Fancy a friendly, just for the joy of it?', [...friendlies, later()]);
  }
  say(name, `Next up: the ${rival.name}. ${rival.intro} You bowl first, then chase. ${rival.overs} overs each, three wickets.`, [{ label: 'Play the match', onPick: () => engine.playMatch(save.beaten) }, practise, later('Later')]);
}

function shop({ name }: Townsperson, engine: Engine) {
  const { save } = game();
  const item = (label: string, cost: number, blurb: string, patch: Partial<SaveData>): DialogOption => ({
    label: `${label}, ${cost} coins`,
    disabled: save.coins < cost,
    onPick: () => { updateSave({ ...patch, coins: game().save.coins - cost }); engine.audio.win(); say(name, blurb); },
  });
  const next = BATS[save.bat + 1];
  const stock = [
    ...(next ? [item(next.name, next.cost, next.blurb, { bat: save.bat + 1 })] : []),
    ...(save.gloves ? [] : [item(GLOVES.name, GLOVES.cost, GLOVES.blurb, { gloves: true })]),
    ...(save.boots ? [] : [item(BOOTS.name, BOOTS.cost, BOOTS.blurb, { boots: true })]),
  ];
  say(name, stock.length ? `Everything here is made by hand. You have ${save.coins} coins.` : 'You’ve bought the whole shop. I’m off for a cup of tea.', [...stock, later('Bye')]);
}

function outfitter({ name }: Townsperson, engine: Engine) {
  const { save } = game();
  const offers = OUTFITS.filter((o) => o.id !== save.outfit && (!o.champion || save.beaten >= RIVALS.length)).map((o): DialogOption => {
    const owned = save.outfits.includes(o.id) || o.cost === 0;
    return {
      label: owned ? `Wear ${o.name}` : `${o.name}, ${o.cost} coins`,
      disabled: !owned && save.coins < o.cost,
      onPick: () => {
        const now = game().save;
        updateSave({ outfit: o.id, outfits: [...new Set([...now.outfits, o.id])], coins: now.coins - (owned ? 0 : o.cost) });
        engine.audio.win();
        say(name, 'Very smart. You’ll wear it to bat for Saltwick, too.', [{ label: 'Try another', onPick: () => outfitter({ name } as Townsperson, engine) }, later('Done')]);
      },
    };
  });
  say(name, `Clothes that survive salt, sand and sliding catches. You have ${save.coins} coins.`, [...offers, later('Bye')]);
}

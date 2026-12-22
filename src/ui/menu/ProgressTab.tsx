import type { ReactNode } from 'react';
import { ERRANDS, ERRAND_IDS } from '@/content/errands';
import { findOutfit } from '@/content/outfits';
import { RIVALS } from '@/content/rivals';
import { BATS, BOOTS, GLOVES } from '@/content/shop';
import { LOST_BALLS, TOWNSFOLK } from '@/content/town';
import { TROPHIES } from '@/content/trophies';
import { useGame } from '@/state/store';

const Row = ({ name, children }: { name: string; children: ReactNode }) => <li><span>{name}</span><span>{children}</span></li>;

export function ProgressTab() {
  const save = useGame((s) => s.save);
  const { stats } = save;
  return (
    <>
      <section>
        <h2>Tide Cup</h2>
        <ol>{RIVALS.map((r, i) => <Row key={r.id} name={r.name}>{i < save.beaten ? 'Beaten' : i === save.beaten && save.practised ? 'Up next' : 'Locked'}</Row>)}</ol>
      </section>
      <section>
        <h2>Trophies, {save.trophies.length} of {TROPHIES.length}</h2>
        <ul className="trophies">{TROPHIES.map((t) => { const won = save.trophies.includes(t.id); return <li key={t.id} data-won={won}><Cup /><span>{t.name}<small>{t.how}{won && '. Won'}</small></span></li>; })}</ul>
      </section>
      <section>
        <h2>Your record</h2>
        <ul>
          <Row name="Matches won">{stats.wins} of {stats.matches}</Row>
          <Row name="Highest score">{stats.highScore}</Row>
          <Row name="Runs">{stats.runs} from {stats.balls} balls</Row>
          <Row name="Sixes and fours">{stats.sixes} and {stats.fours}</Row>
          <Row name="Wickets">{stats.wickets}</Row>
          <Row name="Best bowling">{stats.bestWickets ? `${stats.bestWickets} for ${stats.bestConceded}` : 'None yet'}</Row>
        </ul>
      </section>
      <section>
        <h2>Errands</h2>
        <ul>
          {ERRAND_IDS.map((id) => <Row key={id} name={ERRANDS[id].title}>{save.errands.includes(id) ? 'Done' : `Ask ${TOWNSFOLK.find((t) => t.id === ERRANDS[id].giver)!.name.split(',')[0]}`}</Row>)}
          <Row name="Lost cricket balls">{save.balls.length} of {LOST_BALLS.length}</Row>
        </ul>
      </section>
      <section>
        <h2>Kit</h2>
        <ul>
          <Row name="Bat">{BATS[save.bat]!.name}</Row>
          <Row name="Gloves">{save.gloves ? GLOVES.name : 'Old gloves'}</Row>
          <Row name="Boots">{save.boots ? BOOTS.name : 'Worn boots'}</Row>
          <Row name="Outfit">{findOutfit(save.outfit).name}</Row>
        </ul>
      </section>
    </>
  );
}
const Cup = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v2h3v3c0 3-2 5-4.400 5.200A6 6 0 0 1 13 15.900V18h4v3H7v-3h4v-2.100A6 6 0 0 1 7.400 13.200C5 13 3 11 3 8V5h3V3Zm0 4H5v1c0 1.300.6 2.300 1.500 2.800A9 9 0 0 1 6 8V7Zm12 0v1a9 9 0 0 1-.5 2.800C18.400 10.300 19 9.300 19 8V7h-1Z" /></svg>;

import type { Design } from './model'
import { fmt, IN } from './units'

export function ExtrasTab({ d }: { d: Design }) {
  // Whole-millimetre sizes read better than converted fractions.
  const s = (inches: number, mm: number) => (d.units === 'mm' ? `${mm} mm` : fmt(inches * IN, 'in'))
  const thin = d.thickness < 1.25 * IN
  const guides: { title: string; intro: string; steps: string[]; jig: string; tip: string }[] = [
    {
      title: 'Rounded corners',
      intro: 'Do this first, because grooves and edge profiles follow the corner shape.',
      steps: [
        `Mark a ${s(0.75, 20)} to ${s(1, 25)} radius on each corner with a template, washer or jar lid.`,
        'Cut just outside the line with a bandsaw or jigsaw.',
        'Sand to the line on a disc or belt sander, or trim with a flush-trim bit against a template.',
      ],
      jig: 'Corner radius template clamped or taped to the board.',
      tip: 'When routing, take light passes and climb-cut gently near the corner. End-grain blocks chip easily where the bit leaves the wood.',
    },
    {
      title: 'Juice groove',
      intro: 'A shallow channel around one face to catch liquid.',
      steps: [
        `Set the groove ${s(0.75, 20)} to ${s(1, 25)} in from the edge.`,
        `Fit a ${s(0.5, 12)} round-nose (core box) bit. Plan on a finished depth of ${s(0.25, 6)}.`,
        `Rout in passes no deeper than ${s(1 / 16, 1.5)} to ${s(1 / 8, 3)}, moving clockwise around the inside of a frame. Keep moving, especially at corners, to avoid burning.`,
        'Finish with one very light full-depth pass, then sand with paper wrapped around a dowel.',
      ],
      jig: 'Frame-style template around the board with a guide bushing or top-bearing bit. An edge guide also works if you add stops at the corners.',
      tip: 'Practice on a scrap end-grain block. Dark woods hide burn marks, but maple and cherry do not.',
    },
    {
      title: 'Handles',
      intro: 'Finger grips cut into the short sides make a heavy board much easier to lift.',
      steps: [
        `Mark a slot ${s(4, 100)} long, centered on each short side.`,
        `Place it halfway up the edge, leaving at least ${s(0.375, 10)} of wood above and below.`,
        `Use a ${s(0.5, 12)} to ${s(0.75, 19)} round-nose bit on a router table, set to a final depth of about ${s(0.5, 12)}.`,
        `Lower or pivot the board onto the bit between two stops. Raise the bit ${s(1 / 8, 3)} per pass.`,
      ],
      jig: 'Router table fence with a stop block at each end of the travel. Stand the board against a tall auxiliary fence.',
      tip: `${thin ? `Your ${fmt(d.thickness, d.units)} board is thin for side grips. Use feet instead, or a very shallow slot. ` : ''}For bolt-on handles, use stainless screws in pilot holes and keep them clear of the juice groove.`,
    },
    {
      title: 'Edges and chamfers',
      intro: 'Softened edges are comfortable to hold and far less likely to chip.',
      steps: [
        `Rout a ${s(1 / 8, 3)} roundover or chamfer along the top edge.`,
        `Cut a larger ${s(0.25, 6)} chamfer along the bottom. It lifts the board visually and gives fingers somewhere to go.`,
        'Sand the profile by hand at 150 and 220 grit.',
      ],
      jig: 'A bearing-guided bit in a trim router. The bearing rides on the board edge.',
      tip: 'Rout the side edges with a scrap block clamped at the exit corner to stop blowout.',
    },
    {
      title: 'Feet',
      intro: 'Feet stop the board sliding and let air reach the underside. They also make it one-sided.',
      steps: [
        `Mark a point ${s(1.5, 40)} in from each edge at all four corners.`,
        `Drill pilot holes no deeper than half the board thickness (${fmt(d.thickness / 2, d.units)} here).`,
        'Apply the oil finish and let it soak in.',
        'Attach rubber feet with stainless steel screws and washers. Hand-tighten only.',
      ],
      jig: 'Depth stop or tape flag on the drill bit.',
      tip: `Boards longer than ${s(20, 500)} do better with a fifth and sixth foot at the middle. Skip feet if you want to use both faces.`,
    },
  ]
  return (
    <div className="stack extras">
      <section>
        <h2>Extras</h2>
        <p>These work on any pattern. Add them after the board is flat and trimmed, and before the final sanding and oil. They are not drawn in the preview or counted in the cost.</p>
      </section>
      {guides.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          <p>{g.intro}</p>
          <ol className="simple">{g.steps.map((x) => <li key={x}>{x}</li>)}</ol>
          <p><b className="tag">Jig</b>{g.jig}</p>
          <p><b className="tag">Tip</b>{g.tip}</p>
        </section>
      ))}
    </div>
  )
}

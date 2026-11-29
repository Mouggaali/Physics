import { motion } from 'framer-motion';
import { FlaskConical, Lightbulb } from 'lucide-react';
import { useState } from 'react';
import { RichText, Tex } from '@/components/ui/Tex';
import { Button, Segmented } from '@/components/ui/primitives';
import type { EduContent, ParamGroup } from './types';

type Tab = 'theory' | 'equations' | 'parameters' | 'experiments' | 'insights';

export function LearnPanel<P extends object>({
  content,
  groups,
  onApplyPreset,
}: {
  content: EduContent<P>;
  groups: ParamGroup<P>[];
  onApplyPreset: (preset: Partial<P>) => void;
}) {
  const [tab, setTab] = useState<Tab>('theory');
  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'theory', label: 'Theory' },
            { value: 'equations', label: 'Equations' },
            { value: 'parameters', label: 'Parameters' },
            { value: 'experiments', label: 'Experiments' },
            { value: 'insights', label: 'Insights' },
          ]}
        />
      </div>
      <motion.div key={tab} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="mt-4 text-[12.5px] leading-relaxed text-lab-muted">
        {tab === 'theory' && (
          <div className="flex flex-col gap-5">
            {content.theory.map((s) => (
              <section key={s.title}>
                <h4 className="mb-1.5 font-display text-[13px] font-semibold text-lab-text">{s.title}</h4>
                {s.paragraphs.map((p, i) => (
                  <p key={i} className="mb-2">
                    <RichText text={p} />
                  </p>
                ))}
              </section>
            ))}
            <section>
              <h4 className="mb-1.5 font-display text-[13px] font-semibold text-lab-text">Model assumptions</h4>
              <ul className="list-disc space-y-1 pl-4 marker:text-lab-dim">
                {content.assumptions.map((a) => (
                  <li key={a}>
                    <RichText text={a} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {tab === 'equations' && (
          <div className="flex flex-col gap-3">
            {content.equations.map((e) => (
              <div key={e.label} className="rounded-lg border border-lab-border bg-lab-bg/50 px-3 py-2.5">
                <div className="label-caps mb-1">{e.label}</div>
                <Tex block className="text-lab-text">{e.tex}</Tex>
                {e.note && (
                  <p className="mt-1 text-[11.5px] text-lab-dim">
                    <RichText text={e.note} />
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'parameters' && (
          <div className="flex flex-col gap-4">
            {groups.map((g) => (
              <section key={g.title}>
                <div className="label-caps mb-2">{g.title}</div>
                <dl className="flex flex-col gap-2.5">
                  {g.params.map((d) => (
                    <div key={d.key}>
                      <dt className="flex flex-wrap items-baseline gap-x-2 text-lab-text">
                        <span className="font-medium">{d.label}</span>
                        {d.kind === 'number' && (
                          <>
                            <Tex className="text-lab-muted">{d.symbol}</Tex>
                            <span className="num text-[10.5px] text-lab-dim">
                              [{d.unit || '–'}] · {d.min} … {d.max}
                            </span>
                          </>
                        )}
                      </dt>
                      <dd className="mt-0.5">
                        <RichText text={d.description} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}

        {tab === 'experiments' && (
          <div className="flex flex-col gap-3">
            {content.experiments.map((x, i) => (
              <div key={x.title} className="rounded-lg border border-lab-border bg-lab-bg/50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium text-lab-text">
                    <FlaskConical size={13} className="text-accent" />
                    <span>
                      {i + 1}. {x.title}
                    </span>
                  </div>
                  {x.preset && (
                    <Button size="sm" variant="default" onClick={() => onApplyPreset(x.preset!)}>
                      Set up
                    </Button>
                  )}
                </div>
                <p className="mt-1.5">
                  <RichText text={x.steps} />
                </p>
                <p className="mt-1.5 text-[11.5px] text-lab-dim">
                  <span className="text-lab-muted">Observe: </span>
                  <RichText text={x.observe} />
                </p>
              </div>
            ))}
          </div>
        )}

        {tab === 'insights' && (
          <div className="flex flex-col gap-3">
            {content.insights.map((x) => (
              <div key={x.title} className="flex gap-2.5">
                <Lightbulb size={14} className="mt-0.5 shrink-0 text-signal-amber" />
                <div>
                  <div className="font-medium text-lab-text">{x.title}</div>
                  <p className="mt-0.5">
                    <RichText text={x.body} />
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}

import Link from "next/link";
import { EXTERNAL_LINKS } from "@/lib/site-nav";

export const metadata = {
  title: "MycoDAO | The Mycology BioDAO",
  description:
    "MycoDAO gives researchers, citizen scientists, labs, funders and builders a shared system to collect fungal data, fund experiments and move discoveries toward real-world use.",
};

const PILLARS = [
  {
    key: "NATURE",
    href: "/science",
    body: "MycoDAO connects fungi, mycology, and the wider living world by recognizing mycelium as a bridge between biological systems. We study how fungi link soil, plants, microbes, animals, water, climate, and human infrastructure into one interconnected network of life. Through fungal science, ecological sensing, and bioremediation, we are tracing nature back to its roots and building tools to understand how all biological sciences are connected.",
  },
  {
    key: "MONEY",
    href: "/dao",
    body: "MycoDAO is building a funding network for science, scientists, and research projects that deserve capital but are often overlooked by traditional institutions. We use decentralized funding, tokenized IP, licensing models, grants, biobanks, and community governance to turn fungal discoveries into sustainable economic engines.",
  },
  {
    key: "SCIENCE",
    href: "/projects",
    body: "MycoDAO is building the infrastructure to do real fungal science: laboratories, LAB-IN-A-BOX facilities, DNA sequencing, tissue storage, microscopy, biobanking, field sensors, and automated research equipment, combined with hardware, software, AI, agents and data platforms that take discovery from field collection to commercial application.",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-6 md:py-28">
        <h1 className="font-display text-5xl font-bold leading-tight md:text-7xl">
          Money. Nature.
          <br />
          Science.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-myco-dark-grey">
          MycoDAO exists because science needs more participants, not more gatekeepers. We give researchers, citizen
          scientists, labs, funders, and builders a shared system to collect fungal data, preserve tissue, sequence
          DNA, fund experiments, tokenize discoveries, and move promising IP toward real-world use.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a
            href={EXTERNAL_LINKS.blocks}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-myco-ink px-8 text-base font-medium text-myco-light hover:bg-myco-red"
          >
            Try BLOCKS, our new platform
          </a>
          <Link
            href="/token"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-myco-ink px-8 text-base font-medium hover:border-myco-red hover:text-myco-red"
          >
            Get $MYCO
          </Link>
        </div>
      </section>

      <section className="bg-myco-light-grey">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-14 md:grid-cols-3 md:px-6">
          {PILLARS.map((pillar) => (
            <article key={pillar.key} className="flex flex-col rounded-2xl bg-myco-light p-6">
              <h2 className="font-display text-2xl font-bold">{pillar.key}</h2>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-myco-dark-grey">{pillar.body}</p>
              <Link
                href={pillar.href}
                className="mt-4 inline-flex min-h-[44px] items-center text-sm font-medium text-myco-ink hover:text-myco-red"
              >
                Learn more →
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 text-center md:px-6">
        <h2 className="font-display text-3xl font-bold md:text-4xl">Join the community</h2>
        <a
          href={EXTERNAL_LINKS.discord}
          rel="noopener noreferrer"
          target="_blank"
          className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-full bg-myco-ink px-8 text-base font-medium text-myco-light hover:bg-myco-red"
        >
          Join Discord
        </a>
      </section>
    </>
  );
}

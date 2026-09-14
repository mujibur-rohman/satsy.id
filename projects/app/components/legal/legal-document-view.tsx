import { CheckIcon } from "lucide-react"

import { LegalContact } from "@/components/legal/legal-contact"
import { formatDate, translate, type SupportedLocale } from "@/lib/i18n"
import type { Copy, LegalBlock, LegalDocument } from "@/lib/legal/types"

/**
 * Satu dokumen legal: judul, ringkasan singkat, daftar isi, lalu isinya.
 * Tanpa maskot — halaman ini padat teks dan dibaca dengan serius.
 */
export function LegalDocumentView({
  document,
  locale,
}: {
  document: LegalDocument
  locale: SupportedLocale
}) {
  const text = ([id, en]: Copy) => translate(locale, id, en)

  return (
    <article className="mx-auto w-full max-w-5xl px-6 py-12 sm:py-16">
      <header className="flex max-w-[70ch] flex-col gap-3">
        <h1 className="text-h1 text-balance text-foreground sm:text-display">
          {text(document.title)}
        </h1>
        <p className="text-caption text-muted-foreground" data-numeric>
          {translate(locale, "Berlaku sejak ", "Effective ")}
          <time dateTime={document.effectiveDate}>
            {formatDate(document.effectiveDate, locale, { dateStyle: "long" })}
          </time>
        </p>
        <p className="text-body-lg text-pretty text-muted-foreground">
          {text(document.intro)}
        </p>
      </header>

      <section
        aria-labelledby="ringkasan-judul"
        className="mt-8 flex max-w-[70ch] flex-col gap-4 rounded-2xl bg-secondary px-6 py-6 sm:px-8"
      >
        <h2 id="ringkasan-judul" className="text-h3 text-foreground">
          {translate(locale, "Versi singkatnya", "The short version")}
        </h2>
        <ul className="flex flex-col gap-3">
          {document.highlights.map((item) => (
            <li key={item[0]} className="flex items-start gap-3">
              <CheckIcon
                aria-hidden="true"
                className="mt-1 size-4 shrink-0 text-primary-text"
              />
              <span className="text-body text-secondary-foreground">
                {text(item)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-12 grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16">
        <nav
          aria-labelledby="daftar-isi-judul"
          className="lg:sticky lg:top-24 lg:self-start"
        >
          <h2
            id="daftar-isi-judul"
            className="text-label font-semibold text-foreground"
          >
            {translate(locale, "Daftar isi", "Contents")}
          </h2>
          <ol className="mt-3 flex flex-col gap-1 border-l border-border">
            {document.sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="-ml-px block border-l border-transparent py-1.5 pl-4 text-label text-muted-foreground hover:border-primary hover:text-primary-text"
                >
                  {text(section.title)}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="flex max-w-[70ch] flex-col gap-10">
          {document.sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-judul`}
              className="flex scroll-mt-24 flex-col gap-3"
            >
              <h2
                id={`${section.id}-judul`}
                className="text-h2 text-balance text-foreground"
              >
                <span className="text-primary-text" data-numeric>
                  {index + 1}.{" "}
                </span>
                {text(section.title)}
              </h2>
              {section.blocks.map((block, blockIndex) => (
                <Block key={blockIndex} block={block} locale={locale} />
              ))}
            </section>
          ))}
        </div>
      </div>
    </article>
  )
}

function Block({
  block,
  locale,
}: {
  block: LegalBlock
  locale: SupportedLocale
}) {
  if (block.kind === "contact") {
    return <LegalContact locale={locale} />
  }

  if (block.kind === "ul") {
    return (
      <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-foreground marker:text-muted-foreground">
        {block.items.map(([id, en]) => (
          <li key={id} className="pl-1 text-pretty">
            {translate(locale, id, en)}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <p className="text-body text-pretty text-foreground">
      {translate(locale, block.text[0], block.text[1])}
    </p>
  )
}

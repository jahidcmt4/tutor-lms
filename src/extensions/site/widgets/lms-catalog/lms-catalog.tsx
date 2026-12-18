/**
 * LMS Catalog widget (SITE-01, architecture §7 page `courses`): published courses from `GET /site/catalog`
 * with search, category and level filters, sort, 12 per page and "Load more". Works logged out.
 * Course links go to the Course page (`?course=<slug>`) through `linkTo` (page-urls.ts three-source order);
 * the "Course page link" setting is the owner source until SP-2.
 * Design: `classic` (Free, shared CourseCard grid), `list` and `spotlight` (Pro, CatalogDesigns.tsx);
 * data, filters, states and "Load more" are the same for all three.
 * Start filters can come from the page query (`?q=&category=&level=`) so filtered links can be shared.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FC } from 'react';
import type { CatalogResponse, CourseLevel, PublicCourseCard } from '../../../../lib/types.ts';
import { isAbort, siteErrorMessage, siteRequest } from '../../../../site/api.ts';
import { linkTo, queryParam, viewMode, type ViewMode } from '../../../../site/location.ts';
import { CATALOG, CATALOG_SAMPLES, COMMON } from '../../../../site/strings.ts';
import { CourseCard, CourseCardSkeleton, type CardOptions } from '../../../../site/ui/CourseCard.tsx';
import { BookIcon, ChevronDownIcon, SearchIcon, SortIcon } from '../../../../site/ui/icons.tsx';
import { designProp, useDesign } from '../../../../site/ui/design.ts';
import { Button, ErrorState, ProDesignNote, StateMessage } from '../../../../site/ui/parts.tsx';
import { boolProp, colorProp, intProp, pathProp } from '../../../../site/ui/props.ts';
import { defineWidget, type StringProps } from '../../../../site/ui/widget.ts';
import uiStyles from '../../../../site/ui/ui.module.css';
import { WidgetRoot } from '../../../../site/ui/WidgetRoot.tsx';
import { ListCard, ListSkeleton, SpotlightCard, SpotlightCardSkeleton, SpotlightHero, SpotlightHeroSkeleton } from './CatalogDesigns.tsx';
import { CATALOG_DEFAULTS, CATALOG_DESIGNS, CATALOG_PROPS, COLUMNS_MAX, COLUMNS_MIN, RADIUS_MAX, type CatalogDesign, type CatalogProp } from './lms-catalog.config.ts';
import styles from './lms-catalog.module.css';

type Props = StringProps<CatalogProp>;

const LEVELS: readonly CourseLevel[] = ['beginner', 'intermediate', 'expert', 'all'];
type Sort = 'newest' | 'title';
const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_MAX = 100;

interface Filters {
  q: string;
  category: string;
  level: CourseLevel | '';
  sort: Sort;
}

function startFilters(): Filters {
  const level = queryParam('level') as CourseLevel;
  return {
    q: queryParam('q').slice(0, SEARCH_MAX),
    category: queryParam('category').slice(0, 80),
    level: LEVELS.includes(level) ? level : '',
    sort: queryParam('sort') === 'title' ? 'title' : 'newest',
  };
}

function sampleCards(): PublicCourseCard[] {
  return CATALOG_SAMPLES.map((s, i) => ({
    id: `sample-${i}`,
    slug: '',
    title: s.title,
    summary: s.summary,
    category: s.category,
    level: s.level,
    imageUrl: '',
    priceType: 'free',
    price: 0,
    salePrice: null,
    lessons: s.lessons,
    quizzes: s.quizzes,
    durationMin: s.durationMin,
  }));
}

/** Loading placeholders shaped like the chosen design. */
const LoadingCards: FC<{ design: CatalogDesign; columns: number }> = ({ design, columns }) => {
  if (design === 'list') {
    return (
      <ul className={styles.list} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <li key={i}>
            <ListSkeleton />
          </li>
        ))}
      </ul>
    );
  }
  if (design === 'spotlight') {
    return (
      <ul className={styles.spot} data-cols={columns} aria-hidden="true">
        <li>
          <SpotlightHeroSkeleton />
        </li>
        {Array.from({ length: columns === 1 ? 1 : columns }, (_, i) => (
          <li key={i}>
            <SpotlightCardSkeleton />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={uiStyles.cardGrid} data-cols={columns} aria-hidden="true">
      {Array.from({ length: columns === 1 ? 2 : columns }, (_, i) => (
        <li key={i}>
          <CourseCardSkeleton />
        </li>
      ))}
    </ul>
  );
};

const Catalog: FC<Props> = (props) => {
  const chosenDesign = designProp(props.design, CATALOG_DESIGNS);
  const { design, locked, pending } = useDesign(chosenDesign, CATALOG_DESIGNS);
  const columns = intProp(props.columns, COLUMNS_MIN, COLUMNS_MAX, CATALOG_DEFAULTS.columns);
  const options: CardOptions = {
    showPrice: boolProp(props.showPrice, CATALOG_DEFAULTS.showPrice),
    showLevel: boolProp(props.showLevel, CATALOG_DEFAULTS.showLevel),
    showDuration: boolProp(props.showDuration, CATALOG_DEFAULTS.showDuration),
    showSummary: boolProp(props.showSummary, CATALOG_DEFAULTS.showSummary),
  };
  const accent = colorProp(props.accentColor, CATALOG_DEFAULTS.accentColor);
  const radius = intProp(props.cornerRadius, 0, RADIUS_MAX, CATALOG_DEFAULTS.cornerRadius);
  const coursePage = pathProp(props.coursePageUrl);

  const id = useId();
  const [filters, setFilters] = useState<Filters>(startFilters);
  const [searchText, setSearchText] = useState(filters.q);
  const [items, setItems] = useState<PublicCourseCard[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [mode, setMode] = useState<ViewMode>('Site');
  const inEditor = mode === 'Editor';
  const [categories, setCategories] = useState<string[]>(() => (filters.category ? [filters.category] : []));
  const [reloadKey, setReloadKey] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const focusIndex = useRef<number | null>(null);
  const moreController = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    void viewMode().then((mode) => {
      if (live) setMode(mode);
    });
    return () => {
      live = false;
    };
  }, []);

  // Search waits for a pause in typing.
  useEffect(() => {
    const next = searchText.trim().slice(0, SEARCH_MAX);
    if (next === filters.q) return;
    const timer = setTimeout(() => setFilters((f) => ({ ...f, q: next })), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText, filters.q]);

  const remember = useCallback((cards: PublicCourseCard[]) => {
    setCategories((old) => {
      const seen = new Set(old);
      for (const c of cards) if (c.category) seen.add(c.category);
      return seen.size === old.length ? old : [...seen].sort((a, b) => a.localeCompare(b));
    });
  }, []);

  // First page whenever the filters change.
  useEffect(() => {
    const controller = new AbortController();
    moreController.current?.abort();
    setLoading(true);
    setLoadingMore(false);
    setError('');
    setMoreError('');
    siteRequest<CatalogResponse>('site/catalog', {
      query: { q: filters.q, category: filters.category, level: filters.level, sort: filters.sort, offset: 0 },
      signal: controller.signal,
    })
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        remember(res.items);
      })
      .catch((err: unknown) => {
        if (isAbort(err, controller.signal)) return;
        setItems([]);
        setTotal(0);
        setError(siteErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filters, reloadKey, remember]);

  const loadMore = () => {
    const controller = new AbortController();
    moreController.current = controller;
    setLoadingMore(true);
    setMoreError('');
    const start = items.length;
    siteRequest<CatalogResponse>('site/catalog', {
      query: { q: filters.q, category: filters.category, level: filters.level, sort: filters.sort, offset: start },
      signal: controller.signal,
    })
      .then((res) => {
        const known = new Set(items.map((c) => c.id));
        const fresh = res.items.filter((c) => !known.has(c.id));
        focusIndex.current = fresh.length > 0 ? start : null;
        setItems((old) => [...old, ...fresh]);
        setTotal(fresh.length === 0 ? start : res.total);
        remember(fresh);
      })
      .catch((err: unknown) => {
        if (!isAbort(err, controller.signal)) setMoreError(siteErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMore(false);
      });
  };

  // After "Load more", move keyboard focus to the first new card so the list is not lost.
  useEffect(() => {
    if (focusIndex.current === null) return;
    const link = listRef.current?.children[focusIndex.current]?.querySelector('a');
    focusIndex.current = null;
    link?.focus();
  }, [items]);

  useEffect(() => () => moreController.current?.abort(), []);

  const filtered = Boolean(filters.q || filters.category || filters.level);
  const showSamples = inEditor && !loading && items.length === 0 && !filtered;
  const cards = showSamples ? sampleCards() : items;
  const hasMore = !showSamples && items.length < total;
  const courseHref = useCallback(
    (card: PublicCourseCard) => (card.slug ? linkTo('course', { course: card.slug }, { course: coursePage }) : linkTo('course', {}, { course: coursePage })),
    [coursePage],
  );
  const levelOptions = useMemo(() => LEVELS.map((l) => ({ value: l, label: COMMON.levels[l] })), []);

  const clear = () => {
    setSearchText('');
    setFilters((f) => ({ ...f, q: '', category: '', level: '' }));
  };

  const listClass = design === 'list' ? styles.list : design === 'spotlight' ? styles.spot : uiStyles.cardGrid;

  let body;
  if (loading || pending) {
    // While the plan is still unknown, show the chosen layout's placeholders (no flash of Classic cards).
    body = (
      <div role="status" aria-live="polite">
        <span className="lms-sr-only">{COMMON.loading}</span>
        <LoadingCards design={pending ? chosenDesign : design} columns={columns} />
      </div>
    );
  } else if (error && !inEditor) {
    body = <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  } else if (cards.length === 0) {
    body = filtered ? (
      <StateMessage
        icon={<SearchIcon size={24} />}
        title={CATALOG.noMatch}
        text={CATALOG.noMatchHint}
        action={<Button variant="secondary" onClick={clear}>{CATALOG.clearFilters}</Button>} />
    ) : (
      <StateMessage icon={<BookIcon size={24} />} title={CATALOG.empty} text={CATALOG.emptyHint} />
    );
  } else {
    body = (
      <>
        {showSamples && <p className={styles.note}>{CATALOG.editorSampleNote}</p>}
        <ul ref={listRef} className={listClass} data-cols={columns}>
          {cards.map((card, i) => {
            const cardProps = { course: card, href: courseHref(card), options, badge: showSamples ? COMMON.sample : undefined };
            return (
              <li key={card.id}>
                {design === 'list' ? (
                  <ListCard {...cardProps} />
                ) : design === 'spotlight' ? (
                  i === 0 ? <SpotlightHero {...cardProps} /> : <SpotlightCard {...cardProps} />
                ) : (
                  <CourseCard {...cardProps} headingLevel="h2" />
                )}
              </li>
            );
          })}
        </ul>
        {hasMore && (
          <div className={styles.more}>
            <Button variant="secondary" onClick={loadMore} disabled={loadingMore} aria-busy={loadingMore}>
              {loadingMore ? CATALOG.loadingMore : CATALOG.loadMore}
            </Button>
          </div>
        )}
        {moreError && <ErrorState message={moreError} onRetry={loadMore} />}
      </>
    );
  }

  return (
    <WidgetRoot label={CATALOG.regionLabel} accent={accent} radius={radius} className={styles.root}>
      {locked && mode !== 'Site' && <ProDesignNote />}
      <form className={styles.toolbar} role="search" onSubmit={(e) => e.preventDefault()}>
        <div className={`${styles.field} ${styles.search}`}>
          <label className="lms-sr-only" htmlFor={`${id}-q`}>{CATALOG.searchLabel}</label>
          <SearchIcon className={styles.fieldIcon} size={18} />
          <input
            id={`${id}-q`}
            className={`${styles.control} ${styles.withIcon}`}
            type="search"
            value={searchText}
            maxLength={SEARCH_MAX}
            placeholder={CATALOG.searchPlaceholder}
            autoComplete="off"
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>
        {categories.length > 0 && (
          <div className={`${styles.field} ${styles.select}`}>
            <label className="lms-sr-only" htmlFor={`${id}-cat`}>{CATALOG.categoryLabel}</label>
            <select id={`${id}-cat`} className={`${styles.control} ${styles.selectControl}`} value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}>
              <option value="">{CATALOG.allCategories}</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <ChevronDownIcon className={styles.chevron} size={16} />
          </div>
        )}
        <div className={`${styles.field} ${styles.select}`}>
          <label className="lms-sr-only" htmlFor={`${id}-level`}>{CATALOG.levelLabel}</label>
          <select id={`${id}-level`} className={`${styles.control} ${styles.selectControl}`} value={filters.level} onChange={(e) => setFilters((f) => ({ ...f, level: e.target.value as CourseLevel | '' }))}>
            <option value="">{CATALOG.anyLevel}</option>
            {levelOptions.map((l) => (
              <option key={l.value} value={l.value}>{l.label}</option>
            ))}
          </select>
          <ChevronDownIcon className={styles.chevron} size={16} />
        </div>
        <div className={`${styles.field} ${styles.select}`}>
          <label className="lms-sr-only" htmlFor={`${id}-sort`}>{CATALOG.sortLabel}</label>
          <SortIcon className={styles.fieldIcon} size={16} />
          <select id={`${id}-sort`} className={`${styles.control} ${styles.selectControl} ${styles.withIcon}`} value={filters.sort} onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value === 'title' ? 'title' : 'newest' }))}>
            <option value="newest">{CATALOG.sortNewest}</option>
            <option value="title">{CATALOG.sortTitle}</option>
          </select>
          <ChevronDownIcon className={styles.chevron} size={16} />
        </div>
      </form>
      <div className={styles.summaryRow} aria-live="polite">
        {!loading && !showSamples && items.length > 0 && <span>{CATALOG.results(items.length, total)}</span>}
        {filtered && !loading && <Button variant="link" onClick={clear}>{CATALOG.clearFilters}</Button>}
      </div>
      {body}
    </WidgetRoot>
  );
};

export default defineWidget(Catalog, CATALOG_PROPS);

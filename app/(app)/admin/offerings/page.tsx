import { Suspense, type ReactNode } from 'react';
import type { Metadata } from 'next';
import { ArrowsClockwiseIcon, PlusIcon, TrashIcon, UserSwitchIcon } from '@phosphor-icons/react/ssr';
import { z } from 'zod';
import Loading from '../../loading';
import {
  createOfferings,
  deleteOffering,
  refreshEvaluation,
  setOfferingStatus,
  updateOfferingFaculty,
} from './actions';
import { ActionForm, Field, FieldErrors } from '@/components/action-form';
import { DataTable } from '@/components/data-table';
import { FilterForm } from '@/components/filter-form';
import { FormDialog } from '@/components/form-dialog';
import { PageHeader } from '@/components/page-header';
import { PageIcon } from '@/components/page-icon';
import { PeoplePicker } from '@/components/people-picker';
import { RowMenu, type RowMenuItem } from '@/components/row-menu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  getOfferingStats,
  listBatchesForSelect,
  listCurriculumForSelect,
  listDepartmentFaculty,
  listOfferings,
  listTermsForSelect,
  type OfferingRow,
} from '@/lib/data/offerings';
import { requireViewer } from '@/lib/auth/session';
import { listDepartmentsForSelect } from '@/lib/data/structure';
import { NEED_LABEL, statusTone } from '@/lib/format';
import { objectId, page as pageParam, pageSize } from '@/lib/schemas/common';
import { OFFERING_NEEDS, OFFERING_STATUSES, PROJECT_MODES } from '@/lib/schemas/structure';

export const metadata: Metadata = { title: 'Offerings' };

const Search = z.object({
  page: pageParam.catch(1),
  q: z.string().trim().max(100).optional().catch(undefined),
  term: objectId.optional().catch(undefined),
  department: objectId.optional().catch(undefined),
  status: z.enum(OFFERING_STATUSES).optional().catch(undefined),
  // Admin Home's readiness bars open the offerings with that first gap.
  need: z.enum(OFFERING_NEEDS).optional().catch(undefined),
  // The New offering dialog's first step: the batch, whose programme's curriculum and faculty it lists.
  batch: objectId.optional().catch(undefined),
});

export default function OfferingsPage({ searchParams }: PageProps<'/admin/offerings'>) {
  return (
    <Suspense fallback={<Loading />}>
      <Offerings searchParams={searchParams} />
    </Suspense>
  );
}

async function Offerings({ searchParams }: { searchParams: PageProps<'/admin/offerings'>['searchParams'] }) {
  const { page, q, term, department, status, need, batch } = Search.parse(await searchParams);
  // M14 (ROL-02): a head of department sets up their own department's offerings, so there is no department to pick.
  const viewer = await requireViewer(['admin', 'hod']);
  const admin = viewer.roles.includes('admin');
  const [{ rows, total }, terms, departments, stats] = await Promise.all([
    listOfferings(page, { q, termId: term, departmentId: department, status, need }),
    listTermsForSelect(),
    admin ? listDepartmentsForSelect() : [],
    getOfferingStats(),
  ]);
  const query = Object.fromEntries(
    Object.entries({ q, term, department, status, need }).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  );
  return (
    <PageHeader
      icon={<PageIcon name="offerings" />}
      title="Offerings"
      description="A course taught to one batch (or section) in one term. Students see an offering once it is active."
      actions={<NewOffering batchId={batch} terms={terms} />}
      stats={[
        { label: 'Offerings', value: stats.total, icon: <PageIcon name="offerings" className="size-7" /> },
        { label: 'Active', value: stats.active, icon: <PageIcon name="course" className="size-7" /> },
        { label: 'Draft', value: stats.draft, icon: <PageIcon name="draft" className="size-7" /> },
        { label: 'Completed', value: stats.completed, icon: <PageIcon name="completed" className="size-7" /> },
      ]}
    >
      <FilterForm
        action="/admin/offerings"
        submitLabel="Search"
        search={{ name: 'q', label: 'Search offerings', placeholder: 'Course code or title', defaultValue: q }}
      >
        <NativeSelect name="term" aria-label="Term" defaultValue={term ?? ''}>
          <NativeSelectOption value="">All terms</NativeSelectOption>
          {terms.map((t) => (
            <NativeSelectOption key={t.id} value={t.id}>
              {t.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {admin && (
          <NativeSelect name="department" aria-label="Department" defaultValue={department ?? ''} className="max-w-60">
            <NativeSelectOption value="">All departments</NativeSelectOption>
            {departments.map((d) => (
              <NativeSelectOption key={d.id} value={d.id}>
                {d.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <NativeSelect name="status" aria-label="Status" defaultValue={status ?? ''}>
          <NativeSelectOption value="">Any status</NativeSelectOption>
          {OFFERING_STATUSES.map((s) => (
            <NativeSelectOption key={s} value={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect name="need" aria-label="Readiness" defaultValue={need ?? ''}>
          <NativeSelectOption value="">Any readiness</NativeSelectOption>
          {OFFERING_NEEDS.map((n) => (
            <NativeSelectOption key={n} value={n}>
              {NEED_LABEL[n]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FilterForm>
      <DataTable
        bare
        columns={[
          { header: 'Offering', cell: (o) => <span className="font-medium">{o.title}</span> },
          { header: 'Term', cell: (o) => o.termCode },
          { header: 'Faculty', cell: (o) => <FacultyCell offering={o} /> },
          { header: 'Students', cell: (o) => o.students, className: 'text-right tabular-nums' },
          { header: 'Status', cell: (o) => <Badge variant={statusTone(o.status)}>{o.status}</Badge> },
          { header: 'Actions', cell: (o) => <StatusAction offering={o} /> },
        ]}
        rows={rows}
        rowKey={(o) => o.id}
        total={total}
        page={page}
        pageSize={pageSize}
        query={query}
        path="/admin/offerings"
        empty="No offerings match. Create one with New offering."
      />
    </PageHeader>
  );
}

async function NewOffering({
  batchId,
  terms,
}: {
  batchId?: string;
  terms: { id: string; label: string; current: boolean }[];
}) {
  const batches = await listBatchesForSelect();
  const batch = batches.find((b) => b.id === batchId);
  const [courses, faculty] = batch
    ? await Promise.all([listCurriculumForSelect(batch.programId), listDepartmentFaculty(batch.departmentId)])
    : [[], []];
  const programmes = [...new Set(batches.map((b) => b.programme))];
  const baskets = [...new Set(courses.map((c) => c.basket))];
  const current = terms.find((t) => t.current)?.id ?? '';
  return (
    <FormDialog
      trigger={
        <Button>
          <PlusIcon weight="bold" /> New offering
        </Button>
      }
      size="wide"
      icon={<PageIcon name="offerings" className="size-8" />}
      title="New offering"
      description="One offering per ticked section, each with its students enrolled. The course must be in the batch's programme."
      openParam="offering"
      preface={
        <FilterForm action="/admin/offerings" submitLabel="Continue" plain>
          <input type="hidden" name="new" value="offering" />
          <label className="grid min-w-60 flex-1 gap-1.5 text-sm font-medium">
            Batch
            <NativeSelect name="batch" required defaultValue={batch?.id ?? ''}>
              <NativeSelectOption value="" disabled>
                Choose a batch
              </NativeSelectOption>
              {programmes.map((programme) => (
                <optgroup key={programme} label={programme}>
                  {batches
                    .filter((b) => b.programme === programme)
                    .map((b) => (
                      <NativeSelectOption key={b.id} value={b.id}>
                        {b.label}
                      </NativeSelectOption>
                    ))}
                </optgroup>
              ))}
            </NativeSelect>
          </label>
        </FilterForm>
      }
      action={createOfferings}
      submitLabel="Create offerings and enrol students"
      successMessage="Offerings created and students enrolled."
    >
      {!batch ? (
        <p className="text-muted-foreground text-sm">Choose the batch above and press Continue.</p>
      ) : (
        <div className="group/offering grid gap-5">
          <input type="hidden" name="batchId" value={batch.id} />
          {!batch.departmentId && (
            <p className="text-warning text-sm">
              {batch.programme} has no department yet. Set it on the programme page first.
            </p>
          )}
          <Field name="courseId" label="Course" hint={`From the curriculum of ${batch.programme}.`}>
            <NativeSelect name="courseId" required defaultValue="">
              <NativeSelectOption value="" disabled>
                {courses.length ? 'Choose a course' : 'The programme lists no courses yet'}
              </NativeSelectOption>
              {baskets.map((basket) => (
                <optgroup key={basket ?? '-'} label={basket ?? 'No basket'}>
                  {courses
                    .filter((c) => c.basket === basket)
                    .map((c) => (
                      <NativeSelectOption key={c.id} value={c.id} data-project={c.project || undefined}>
                        {c.label}
                      </NativeSelectOption>
                    ))}
                </optgroup>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field name="termId" label="Term">
              <NativeSelect name="termId" required defaultValue={current}>
                <NativeSelectOption value="" disabled>
                  Choose a term
                </NativeSelectOption>
                {terms.map((t) => (
                  <NativeSelectOption key={t.id} value={t.id}>
                    {t.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <fieldset className="grid content-start gap-2">
              <legend className="mb-2 text-sm font-medium">Sections</legend>
              {batch.sections.length === 0 ? (
                <>
                  <input type="hidden" name="sections[]" value="*" />
                  <p className="text-muted-foreground text-sm">
                    The batch has no sections: one offering for all of it.
                  </p>
                </>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {batch.sections.map((section) => (
                    <Chip key={section} name="sections[]" value={section} checked>
                      Section {section}
                    </Chip>
                  ))}
                </div>
              )}
              <FieldErrors name="sections[]" />
            </fieldset>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Faculty</legend>
            {faculty.length > 0 ? (
              <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                {faculty.map((f) => (
                  <Chip key={f.id} name="faculty[]" value={f.id}>
                    {f.label}
                  </Chip>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">No faculty in this programme&apos;s department yet.</p>
            )}
            <FieldErrors name="faculty[]" />
          </fieldset>
          <div className="grid gap-2">
            <span className="text-sm font-medium">Faculty from other departments (optional)</span>
            <PeoplePicker
              name="faculty[]"
              initial={[]}
              max={5}
              scope="faculty"
              placeholder="Search staff by name or email"
            />
            <p className="text-muted-foreground text-xs">One to five faculty in all, with those ticked above.</p>
            <FieldErrors name="otherFaculty" />
          </div>
          {/* Shown only when the chosen course has project credits (CSS only); the server checks it either way. */}
          <fieldset className="hidden gap-2 group-has-[option[data-project]:checked]/offering:grid">
            <legend className="mb-2 text-sm font-medium">How projects are tracked</legend>
            <div className="flex flex-wrap gap-2">
              {PROJECT_MODES.map((mode) => (
                <label
                  key={mode}
                  className="ring-border has-checked:bg-primary/10 has-checked:ring-primary/40 flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1"
                >
                  <input type="radio" name="projectMode" value={mode} className="accent-primary size-4" />
                  {mode === 'github' ? 'GitHub repositories' : 'Task tracker'}
                </label>
              ))}
            </div>
            <FieldErrors name="projectMode" />
          </fieldset>
        </div>
      )}
    </FormDialog>
  );
}

function Chip({
  name,
  value,
  checked,
  children,
}: {
  name: string;
  value: string;
  checked?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="ring-border has-checked:bg-primary/10 has-checked:text-primary has-checked:ring-primary/40 flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm ring-1 transition-colors">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="accent-primary size-4" />
      {children}
    </label>
  );
}

function FacultyCell({ offering }: { offering: OfferingRow }) {
  return (
    <div className="flex items-center gap-1">
      <span className="text-sm">{offering.faculty.map((f) => f.name).join(', ') || 'None'}</span>
      <FormDialog
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label={`Change faculty of ${offering.title}`}>
            <UserSwitchIcon weight="duotone" />
          </Button>
        }
        icon={<PageIcon name="faculty" className="size-8" />}
        title="Change faculty"
        description={offering.title}
        action={updateOfferingFaculty}
        submitLabel="Save faculty"
        successMessage="Faculty saved."
      >
        <input type="hidden" name="offeringId" value={offering.id} />
        <div className="grid gap-2">
          <span className="text-sm font-medium">Faculty</span>
          <PeoplePicker
            name="faculty[]"
            initial={offering.faculty.map((f) => ({ id: f.id, name: f.name, detail: f.email, staff: true }))}
            max={5}
            scope="faculty"
            placeholder="Search faculty by name or email"
          />
          <p className="text-muted-foreground text-xs">One to five faculty, from any department.</p>
          <FieldErrors name="faculty[]" />
          <FieldErrors name="otherFaculty" />
        </div>
      </FormDialog>
    </div>
  );
}

function StatusAction({ offering }: { offering: OfferingRow }) {
  if (offering.status === 'completed' && !offering.refreshable) {
    return <span className="text-muted-foreground text-sm">—</span>;
  }
  // M06 (AC-M06-04): rarely needed, so they wait in the row's menu.
  const items: RowMenuItem[] = [];
  if (offering.refreshable) {
    items.push({
      kind: 'action',
      label: 'Refresh the evaluation policy',
      icon: <ArrowsClockwiseIcon />,
      action: refreshEvaluation,
      fields: { offeringId: offering.id },
      confirm: {
        title: 'Refresh the evaluation policy?',
        message:
          'This offering takes the evaluation policy as it is in Settings now, and its internal marks are worked out again with it. The change is audited.',
        confirmLabel: 'Refresh',
      },
    });
  }
  if (offering.status === 'draft') {
    if (items.length > 0) items.push({ kind: 'separator' });
    items.push({
      kind: 'action',
      label: 'Delete',
      icon: <TrashIcon />,
      destructive: true,
      action: deleteOffering,
      fields: { offeringId: offering.id },
      confirm: {
        title: `Delete “${offering.title}”?`,
        message: `It is removed for good${offering.students > 0 ? `, and its ${offering.students === 1 ? 'student is' : `${offering.students} students are`} unenrolled` : ''}. Only a draft with no lessons, classes, assessments, projects or marks can be deleted.`,
        confirmLabel: 'Delete offering',
        destructive: true,
      },
    });
  }
  return (
    <span className="flex items-center gap-1">
      <StatusChange offering={offering} />
      {items.length > 0 && <RowMenu label={offering.title} items={items} />}
    </span>
  );
}

function StatusChange({ offering }: { offering: OfferingRow }) {
  if (offering.status === 'completed') return null;
  const activating = offering.status === 'draft';
  return (
    <ActionForm
      action={setOfferingStatus}
      submitLabel={activating ? 'Activate' : 'Mark completed'}
      submitVariant={activating ? 'default' : 'destructive'}
      submitSize="sm"
      confirm={
        activating
          ? { title: 'Activate this offering?', message: 'Enrolled students will see it in their courses.' }
          : { title: 'Mark this offering completed?', message: 'It cannot be set back to active.' }
      }
    >
      <input type="hidden" name="offeringId" value={offering.id} />
      <input type="hidden" name="status" value={activating ? 'active' : 'completed'} />
    </ActionForm>
  );
}

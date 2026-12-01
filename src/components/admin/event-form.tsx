"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSafeActionState } from "@/hooks/use-safe-action-state";
import type { ActionState } from "@/lib/admin/action-state";
import { schoolYearOf } from "@/lib/school-year";
import type { RichTextDoc } from "@/lib/types";
import {
  AdminField,
  FormAlert,
  FormSection,
  keepValuesOnSubmit,
  NativeSelect,
  StickyActions,
  SubmitButton,
} from "./form";
import { ImageField } from "./image-field";
import { RichTextEditor } from "./rich-text-editor";
import { SdgPicker } from "./sdg-picker";
import { SlugField } from "./slug-field";

/** Placeholder: the school year of the day the page was opened. */
const EXAMPLE_YEAR = schoolYearOf(Date.now());

type EventFormValues = {
  title: string;
  titleEn: string | null;
  slug: string;
  summary: string;
  summaryEn: string | null;
  location: string;
  locationEn: string | null;
  coverUrl: string | null;
  startsAt: string;
  endsAt: string;
  content: RichTextDoc | null;
  contentEn: RichTextDoc | null;
  published: boolean;
  allDay: boolean;
  signupEnabled: boolean;
  signupCapacity: number | null;
  signupDeadline: string;
  direction: string | null;
  schoolYear: string | null;
  reachInPerson: string | null;
  reachInPersonEn: string | null;
  reachOnline: number | null;
  donationAmount: number | null;
  partners: string[];
  beneficiaries: string[];
  sdgs: number[];
  adminNote: string;
};

export function EventForm({
  action,
  initial,
}: {
  action: (prev: ActionState, data: FormData) => Promise<ActionState>;
  initial?: EventFormValues;
}) {
  const [state, formAction] = useSafeActionState(action, {});
  const e = state.fieldErrors ?? {};

  return (
    <form
      action={formAction}
      onSubmit={keepValuesOnSubmit(formAction)}
      data-guard
      className="grid gap-6 xl:grid-cols-[1fr_20rem]"
    >
      <div className="space-y-6">
        <FormAlert state={state} />
        <FormSection title="Үндсэн мэдээлэл">
          <AdminField label="Нэр" htmlFor="title" required errors={e.title}>
            <Input id="title" name="title" defaultValue={initial?.title} required maxLength={200} />
          </AdminField>
          <AdminField
            label="Хаяг (URL)"
            htmlFor="slug"
            hint="Хоосон орхивол нэрнээс автоматаар үүсгэнэ."
            errors={e.slug}
          >
            <SlugField
              id="slug"
              name="slug"
              defaultValue={initial?.slug}
              sourceId="title"
              locked={!!initial?.slug && !!initial?.published}
            />
          </AdminField>
          <AdminField label="Товч тайлбар" htmlFor="summary" required errors={e.summary}>
            <Textarea
              id="summary"
              name="summary"
              defaultValue={initial?.summary}
              rows={2}
              maxLength={400}
              required
            />
          </AdminField>
          <AdminField label="Байршил" htmlFor="location" required errors={e.location}>
            <Input
              id="location"
              name="location"
              defaultValue={initial?.location}
              required
              maxLength={200}
            />
          </AdminField>
          <AdminField label="Дэлгэрэнгүй" htmlFor="content" errors={e.content}>
            <RichTextEditor
              id="content"
              name="content"
              label="Дэлгэрэнгүй"
              defaultValue={initial?.content}
            />
          </AdminField>
        </FormSection>
        <FormSection
          title="Англи хувилбар (заавал биш)"
          description="Хоосон бол англи хувилбарт монгол текст харагдана."
        >
          <AdminField label="Нэр (англи)" htmlFor="titleEn" errors={e.titleEn}>
            <Input
              id="titleEn"
              name="titleEn"
              defaultValue={initial?.titleEn ?? ""}
              maxLength={200}
            />
          </AdminField>
          <AdminField label="Товч тайлбар (англи)" htmlFor="summaryEn" errors={e.summaryEn}>
            <Textarea
              id="summaryEn"
              name="summaryEn"
              defaultValue={initial?.summaryEn ?? ""}
              rows={2}
              maxLength={400}
            />
          </AdminField>
          <AdminField label="Байршил (англи)" htmlFor="locationEn" errors={e.locationEn}>
            <Input
              id="locationEn"
              name="locationEn"
              defaultValue={initial?.locationEn ?? ""}
              maxLength={200}
            />
          </AdminField>
          <AdminField label="Дэлгэрэнгүй (англи)" htmlFor="contentEn" errors={e.contentEn}>
            <RichTextEditor
              id="contentEn"
              name="contentEn"
              label="Дэлгэрэнгүй (англи)"
              defaultValue={initial?.contentEn}
            />
          </AdminField>
        </FormSection>
      </div>
      <div className="space-y-6">
        <FormSection title="Цаг хугацаа" description="Улаанбаатарын цагаар">
          <AdminField label="Эхлэх" htmlFor="startsAt" required errors={e.startsAt}>
            <Input
              id="startsAt"
              name="startsAt"
              type="datetime-local"
              defaultValue={initial?.startsAt}
              required
            />
          </AdminField>
          <AdminField label="Дуусах" htmlFor="endsAt" errors={e.endsAt}>
            <Input id="endsAt" name="endsAt" type="datetime-local" defaultValue={initial?.endsAt} />
          </AdminField>
          <div className="flex items-start gap-2">
            <Checkbox
              id="allDay"
              name="allDay"
              defaultChecked={initial?.allDay ?? false}
              className="mt-0.5"
            />
            <Label htmlFor="allDay" className="leading-snug">
              Зөвхөн огноо (цаг тодорхойгүй — сайт дээр цаг харуулахгүй)
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="published"
              name="published"
              defaultChecked={initial?.published ?? false}
            />
            <Label htmlFor="published">Сайт дээр нийтлэх</Label>
          </div>
        </FormSection>
        <FormSection
          title="Сайн дурын бүртгэл"
          description="Асаавал гишүүд «Миний хэсэг»-ээс бүртгүүлнэ. Орон дүүрвэл хүлээлгийн жагсаалтад орно."
        >
          <div className="flex items-start gap-2">
            <Checkbox
              id="signupEnabled"
              name="signupEnabled"
              defaultChecked={initial?.signupEnabled ?? false}
              className="mt-0.5"
            />
            <Label htmlFor="signupEnabled" className="leading-snug">
              Гишүүдэд бүртгэл нээх
            </Label>
          </div>
          <AdminField
            label="Орон тоо"
            htmlFor="signupCapacity"
            hint="Хоосон бол хязгааргүй."
            errors={e.signupCapacity}
          >
            <Input
              id="signupCapacity"
              name="signupCapacity"
              inputMode="numeric"
              defaultValue={initial?.signupCapacity ?? ""}
              className="max-w-24"
            />
          </AdminField>
          <AdminField
            label="Бүртгэл хаагдах"
            htmlFor="signupDeadline"
            hint="Хоосон бол арга хэмжээ эхлэх үед хаагдана."
            errors={e.signupDeadline}
          >
            <Input
              id="signupDeadline"
              name="signupDeadline"
              type="datetime-local"
              defaultValue={initial?.signupDeadline}
            />
          </AdminField>
        </FormSection>
        <FormSection
          title="Нүүр зураг"
          description="Зураггүй бол чиглэл, тогтвортой хөгжлийн зорилготой загвар харагдана."
        >
          <ImageField
            id="coverUrl"
            name="coverUrl"
            defaultValue={initial?.coverUrl}
            kind="events"
          />
        </FormSection>
        <FormSection
          title="Тайлангийн мэдээлэл"
          description="Заавал биш. Хоосон талбар сайт дээр харагдахгүй."
        >
          <AdminField label="Чиглэл" htmlFor="direction">
            <NativeSelect id="direction" name="direction" defaultValue={initial?.direction ?? ""}>
              <option value="">—</option>
              <option value="activity">Нөлөөлөл</option>
              <option value="education">Боловсрол</option>
              <option value="charity">Хандив</option>
            </NativeSelect>
          </AdminField>
          <AdminField label="Хичээлийн жил" htmlFor="schoolYear" errors={e.schoolYear}>
            <Input
              id="schoolYear"
              name="schoolYear"
              defaultValue={initial?.schoolYear ?? ""}
              placeholder={EXAMPLE_YEAR}
            />
          </AdminField>
          <AdminField
            label="Биечлэн хүрсэн"
            htmlFor="reachInPerson"
            hint="Тайланд бичигдсэнээр: 137, 50+, ~500"
            errors={e.reachInPerson}
          >
            <Input
              id="reachInPerson"
              name="reachInPerson"
              defaultValue={initial?.reachInPerson ?? ""}
              maxLength={40}
            />
          </AdminField>
          <AdminField label="Биечлэн хүрсэн (англи)" htmlFor="reachInPersonEn">
            <Input
              id="reachInPersonEn"
              name="reachInPersonEn"
              defaultValue={initial?.reachInPersonEn ?? ""}
              maxLength={40}
            />
          </AdminField>
          <AdminField label="Онлайнаар хүрсэн" htmlFor="reachOnline" errors={e.reachOnline}>
            <Input
              id="reachOnline"
              name="reachOnline"
              inputMode="numeric"
              defaultValue={initial?.reachOnline ?? ""}
            />
          </AdminField>
          <AdminField
            label="Цуглуулсан хандив (₮)"
            htmlFor="donationAmount"
            errors={e.donationAmount}
          >
            <Input
              id="donationAmount"
              name="donationAmount"
              inputMode="numeric"
              defaultValue={initial?.donationAmount ?? ""}
            />
          </AdminField>
          <AdminField label="Хамтрагч (таслалаар)" htmlFor="partners" errors={e.partners}>
            <Input
              id="partners"
              name="partners"
              defaultValue={initial?.partners.join(", ") ?? ""}
            />
          </AdminField>
          <AdminField
            label="Хандив хүлээн авагч (таслалаар)"
            htmlFor="beneficiaries"
            errors={e.beneficiaries}
          >
            <Input
              id="beneficiaries"
              name="beneficiaries"
              defaultValue={initial?.beneficiaries.join(", ") ?? ""}
            />
          </AdminField>
          <div className="space-y-2">
            <p id="sdgs-label" className="text-sm font-semibold">
              Тогтвортой хөгжлийн зорилго
            </p>
            <SdgPicker name="sdgs" defaultValue={initial?.sdgs} labelledBy="sdgs-label" />
            {e.sdgs?.map((m) => (
              <p key={m} className="text-sm text-destructive">
                {m}
              </p>
            ))}
          </div>
          <AdminField
            label="Админы тэмдэглэл"
            htmlFor="adminNote"
            hint="Зөвхөн админд харагдана (жишээ: тайлангийн өгөгдлийн зөрүү)."
          >
            <Textarea
              id="adminNote"
              name="adminNote"
              rows={3}
              defaultValue={initial?.adminNote ?? ""}
              maxLength={2000}
              className={initial?.adminNote ? "border-warning bg-warning-soft" : undefined}
            />
          </AdminField>
        </FormSection>
      </div>
      <StickyActions className="lg:col-span-2">
        <SubmitButton />
      </StickyActions>
    </form>
  );
}

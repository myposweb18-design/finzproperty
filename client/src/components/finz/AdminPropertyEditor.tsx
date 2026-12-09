import { useEffect, useMemo, useState } from "react";
import { Plus, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { Property } from "@shared/marketplace";

type Draft = {
  slug: string;
  title: string;
  intent: "buy" | "rent";
  kind: Property["kind"];
  location: string;
  district: string;
  city: string;
  price: string;
  bedrooms: string;
  bathrooms: string;
  landSize: string;
  floorArea: string;
  image: string;
  gallery: string;
  featured: boolean;
  verified: boolean;
  tag: string;
  agentId: string;
  description: string;
  amenities: string;
  posted: string;
  status: Property["status"];
  subtype: string;
  shortTerm: boolean;
  urgent: boolean;
  ready: boolean;
  offPlan: boolean;
  videoUrl: string;
  tourUrl: string;
  developmentId: string;
};

const toDraft = (property: Property): Draft => ({
  slug: property.slug,
  title: property.title,
  intent: property.intent,
  kind: property.kind,
  location: property.location,
  district: property.district,
  city: property.city,
  price: String(property.price),
  bedrooms: String(property.bedrooms),
  bathrooms: String(property.bathrooms),
  landSize: property.landSize ?? "",
  floorArea: property.floorArea ?? "",
  image: property.image,
  gallery: property.gallery.join("\n"),
  featured: Boolean(property.featured),
  verified: Boolean(property.verified),
  tag: property.tag ?? "",
  agentId: String(property.agentId),
  description: property.description,
  amenities: property.amenities.join("\n"),
  posted: property.posted,
  status: property.status,
  subtype: property.subtype ?? "",
  shortTerm: Boolean(property.shortTerm),
  urgent: Boolean(property.urgent),
  ready: Boolean(property.ready),
  offPlan: Boolean(property.offPlan),
  videoUrl: property.videoUrl ?? "",
  tourUrl: property.tourUrl ?? "",
  developmentId: property.developmentId ? String(property.developmentId) : "",
});

const newPropertyDraft: Draft = {
  slug: "new-property",
  title: "New property",
  intent: "buy",
  kind: "House",
  location: "Colombo",
  district: "Colombo",
  city: "Colombo",
  price: "0",
  bedrooms: "0",
  bathrooms: "0",
  landSize: "",
  floorArea: "",
  image: "/media/photo-99b4b8fd399e8783.webp",
  gallery: "/media/photo-99b4b8fd399e8783.webp",
  featured: false,
  verified: false,
  tag: "NEW",
  agentId: "1",
  description: "Add a description for this property.",
  amenities: "",
  posted: "Just now",
  status: "pending",
  subtype: "",
  shortTerm: false,
  urgent: false,
  ready: false,
  offPlan: false,
  videoUrl: "",
  tourUrl: "",
  developmentId: "",
};

const payloadFromDraft = (draft: Draft) => ({
  slug: draft.slug,
  title: draft.title,
  intent: draft.intent,
  kind: draft.kind,
  location: draft.location,
  district: draft.district,
  city: draft.city,
  price: Number(draft.price),
  bedrooms: Number(draft.bedrooms),
  bathrooms: Number(draft.bathrooms),
  landSize: draft.landSize || null,
  floorArea: draft.floorArea || null,
  image: draft.image,
  gallery: draft.gallery
    .split("\n")
    .map(value => value.trim())
    .filter(Boolean),
  featured: draft.featured,
  verified: draft.verified,
  tag: draft.tag || null,
  agentId: Number(draft.agentId),
  description: draft.description,
  amenities: draft.amenities
    .split("\n")
    .map(value => value.trim())
    .filter(Boolean),
  posted: draft.posted,
  status: draft.status,
  subtype: draft.subtype || null,
  shortTerm: draft.shortTerm,
  urgent: draft.urgent,
  ready: draft.ready,
  offPlan: draft.offPlan,
  videoUrl: draft.videoUrl || null,
  tourUrl: draft.tourUrl || null,
  developmentId: draft.developmentId ? Number(draft.developmentId) : null,
});

export function AdminPropertyEditor({
  properties,
}: {
  properties: Property[];
}) {
  const [selectedId, setSelectedId] = useState<number | null>(
    properties[0]?.id ?? null
  );
  const [isCreating, setIsCreating] = useState(false);
  const selected =
    properties.find(property => property.id === selectedId) ?? properties[0];
  const [draft, setDraft] = useState<Draft | null>(
    selected ? toDraft(selected) : null
  );
  const update = trpc.portal.updateProperty.useMutation();
  const create = trpc.portal.createProperty.useMutation();
  const remove = trpc.portal.deleteProperty.useMutation();
  const upload = trpc.portal.uploadPropertyImage.useMutation();
  const utils = trpc.useUtils();
  useEffect(() => {
    if (selected && !isCreating) setDraft(toDraft(selected));
    if (!selected && properties[0] && !isCreating) {
      setSelectedId(properties[0].id);
      setDraft(toDraft(properties[0]));
    }
  }, [selected?.id, isCreating, properties]);
  const updateField = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft(current => (current ? { ...current, [key]: value } : current));
  const galleryPreview = useMemo(
    () =>
      draft?.gallery
        .split("\n")
        .map(value => value.trim())
        .filter(Boolean) ?? [],
    [draft?.gallery]
  );
  const uploadFiles = async (
    files: FileList | null,
    target: "main" | "gallery"
  ) => {
    if (!files?.length || !draft || !selected) return;
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        if (
          !file.type ||
          !["image/jpeg", "image/png", "image/gif", "image/webp"].includes(
            file.type
          )
        ) {
          throw new Error("Only JPG, PNG, GIF and WebP images are supported.");
        }
        if (file.size > 8 * 1024 * 1024) {
          throw new Error("Each image must be smaller than 8 MB.");
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
          binary += String.fromCharCode(
            ...bytes.subarray(offset, offset + 0x8000)
          );
        }
        const result = await upload.mutateAsync({
          propertyId: selected.id,
          contentType: file.type as
            | "image/jpeg"
            | "image/png"
            | "image/gif"
            | "image/webp",
          dataBase64: btoa(binary),
        });
        uploaded.push(result.url);
      }
      if (target === "main" && uploaded[0]) updateField("image", uploaded[0]);
      if (target === "gallery" && uploaded.length) {
        updateField("gallery", [...galleryPreview, ...uploaded].join("\n"));
      }
      toast.success(
        `${uploaded.length} image${uploaded.length === 1 ? "" : "s"} uploaded`
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Image upload failed"
      );
    }
  };
  const payload = draft
    ? {
        slug: draft.slug,
        title: draft.title,
        intent: draft.intent,
        kind: draft.kind,
        location: draft.location,
        district: draft.district,
        city: draft.city,
        price: Number(draft.price),
        bedrooms: Number(draft.bedrooms),
        bathrooms: Number(draft.bathrooms),
        landSize: draft.landSize || null,
        floorArea: draft.floorArea || null,
        image: draft.image,
        gallery: galleryPreview.length ? galleryPreview : [draft.image],
        featured: draft.featured,
        verified: draft.verified,
        tag: draft.tag || null,
        agentId: Number(draft.agentId),
        description: draft.description,
        amenities: draft.amenities
          .split("\n")
          .map(value => value.trim())
          .filter(Boolean),
        posted: draft.posted,
        status: draft.status,
        subtype: draft.subtype || null,
        shortTerm: draft.shortTerm,
        urgent: draft.urgent,
        ready: draft.ready,
        offPlan: draft.offPlan,
        videoUrl: draft.videoUrl || null,
        tourUrl: draft.tourUrl || null,
        developmentId: draft.developmentId ? Number(draft.developmentId) : null,
      }
    : null;
  const addProperty = async () => {
    try {
      const newProperty = await create.mutateAsync({
        ...payloadFromDraft(newPropertyDraft),
      });
      if (!newProperty) throw new Error("Property was not created");
      setIsCreating(false);
      setSelectedId(newProperty.id);
      setDraft(toDraft(newProperty));
      toast.success("New property card created");
      await Promise.all([
        utils.portal.adminProperties.invalidate(),
        utils.marketplace.listings.invalidate(),
      ]);
    } catch {
      toast.error("We couldn't create the property card.");
    }
  };
  const deleteProperty = async () => {
    if (
      !selected ||
      !window.confirm(`Delete “${selected.title}”? This cannot be undone.`)
    )
      return;
    try {
      await remove.mutateAsync({ id: selected.id });
      setSelectedId(null);
      setDraft(null);
      toast.success("Property card deleted");
      await Promise.all([
        utils.portal.adminProperties.invalidate(),
        utils.marketplace.listings.invalidate(),
      ]);
    } catch {
      toast.error("We couldn't delete this property card.");
    }
  };
  if (!properties.length && !draft)
    return (
      <div className="mt-6 rounded-2xl border border-dashed border-[#dcd6ca] bg-[#fffdf9] p-8 text-center">
        <p className="text-sm text-[#7d898f]">
          No property records are available to edit.
        </p>
        <button
          type="button"
          onClick={() => void addProperty()}
          disabled={create.isPending}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#0b1f33] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
        >
          <Plus size={14} />{" "}
          {create.isPending ? "Creating…" : "Add new property"}
        </button>
      </div>
    );
  if (!draft || !selected) return null;
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await update.mutateAsync({
        id: selected.id,
        slug: draft.slug,
        title: draft.title,
        intent: draft.intent,
        kind: draft.kind,
        location: draft.location,
        district: draft.district,
        city: draft.city,
        price: Number(draft.price),
        bedrooms: Number(draft.bedrooms),
        bathrooms: Number(draft.bathrooms),
        landSize: draft.landSize || null,
        floorArea: draft.floorArea || null,
        image: draft.image,
        gallery: galleryPreview.length ? galleryPreview : [draft.image],
        featured: draft.featured,
        verified: draft.verified,
        tag: draft.tag || null,
        agentId: Number(draft.agentId),
        description: draft.description,
        amenities: draft.amenities
          .split("\n")
          .map(value => value.trim())
          .filter(Boolean),
        posted: draft.posted,
        status: draft.status,
        subtype: draft.subtype || null,
        shortTerm: draft.shortTerm,
        urgent: draft.urgent,
        ready: draft.ready,
        offPlan: draft.offPlan,
        videoUrl: draft.videoUrl || null,
        tourUrl: draft.tourUrl || null,
        developmentId: draft.developmentId ? Number(draft.developmentId) : null,
      });
      toast.success("Property card updated");
      await Promise.all([
        utils.portal.adminProperties.invalidate(),
        utils.marketplace.listings.invalidate(),
        utils.marketplace.property.invalidate(),
      ]);
    } catch {
      toast.error(
        "We couldn't save this property. Check the required fields and try again."
      );
    }
  };
  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-[250px_1fr]">
      <div className="space-y-2">
        {properties.map(property => (
          <button
            type="button"
            key={property.id}
            onClick={() => setSelectedId(property.id)}
            className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left ${property.id === selected.id ? "border-[#c39b45] bg-[#fff8e8]" : "border-[#eee9e0] bg-white"}`}
          >
            <img
              src={property.image}
              alt=""
              className="h-12 w-16 rounded-lg object-cover"
            />
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold">
                {property.title}
              </span>
              <span className="mt-1 block text-[11px] text-[#89949a]">
                {property.status} · #{property.id}
              </span>
            </span>
          </button>
        ))}
      </div>
      <form
        onSubmit={save}
        className="rounded-[22px] border border-[#e5dfd4] bg-white p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.17em] text-[#ad8436]">
              Edit selected listing #{selected.id}
            </p>
            <h3 className="mt-2 font-display text-2xl font-semibold">
              Card content and media
            </h3>
            <p className="mt-1 text-xs text-[#7d898f]">
              Upload JPG, PNG, GIF or WebP files up to 8 MB, or use one URL per
              line for gallery images and amenities.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void addProperty()}
              disabled={create.isPending}
              className="inline-flex items-center gap-2 rounded-full border border-[#d9c59a] bg-[#fffaf0] px-4 py-2.5 text-xs font-semibold text-[#8d6a2d] disabled:opacity-60"
            >
              <Plus size={14} />
              {create.isPending ? "Creating…" : "Add new property"}
            </button>
            <button
              type="button"
              onClick={() => void deleteProperty()}
              disabled={remove.isPending}
              className="inline-flex items-center gap-2 rounded-full border border-[#e4b9b1] px-4 py-2.5 text-xs font-semibold text-[#a44e43] disabled:opacity-60"
            >
              <Trash2 size={14} />
              {remove.isPending ? "Deleting…" : "Delete"}
            </button>
            <button
              disabled={update.isPending}
              className="inline-flex items-center gap-2 rounded-full bg-[#0b1f33] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              <Save size={14} />
              {update.isPending ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Field
            label="Property name / title"
            value={draft.title}
            onChange={value => updateField("title", value)}
            className="md:col-span-2"
          />
          <Field
            label="Slug"
            value={draft.slug}
            onChange={value => updateField("slug", value)}
          />
          <Field
            label="Card label / tag"
            value={draft.tag}
            onChange={value => updateField("tag", value)}
            placeholder="FEATURED"
          />
          <SelectField
            label="Listing intent"
            value={draft.intent}
            onChange={value => updateField("intent", value as Draft["intent"])}
            options={["buy", "rent"]}
          />
          <SelectField
            label="Property kind"
            value={draft.kind}
            onChange={value => updateField("kind", value as Draft["kind"])}
            options={[
              "House",
              "Apartment",
              "Land",
              "Commercial",
              "Bungalow",
              "Villa",
              "Studio",
              "Annex",
              "Hostel",
              "Room",
            ]}
          />
          <SelectField
            label="Status"
            value={draft.status}
            onChange={value => updateField("status", value as Draft["status"])}
            options={["active", "pending", "sold"]}
          />
          <Field
            label="Price (LKR)"
            type="number"
            value={draft.price}
            onChange={value => updateField("price", value)}
          />
          <Field
            label="Location shown on card"
            value={draft.location}
            onChange={value => updateField("location", value)}
          />
          <Field
            label="District"
            value={draft.district}
            onChange={value => updateField("district", value)}
          />
          <Field
            label="City"
            value={draft.city}
            onChange={value => updateField("city", value)}
          />
          <Field
            label="Bedrooms"
            type="number"
            value={draft.bedrooms}
            onChange={value => updateField("bedrooms", value)}
          />
          <Field
            label="Bathrooms"
            type="number"
            value={draft.bathrooms}
            onChange={value => updateField("bathrooms", value)}
          />
          <Field
            label="Floor area"
            value={draft.floorArea}
            onChange={value => updateField("floorArea", value)}
            placeholder="1,240 sq ft"
          />
          <Field
            label="Land size"
            value={draft.landSize}
            onChange={value => updateField("landSize", value)}
            placeholder="10 perches"
          />
          <Field
            label="Agent ID"
            type="number"
            value={draft.agentId}
            onChange={value => updateField("agentId", value)}
          />
          <Field
            label="Posted label"
            value={draft.posted}
            onChange={value => updateField("posted", value)}
            placeholder="4 hours ago"
          />
          <div className="md:col-span-2 grid gap-3">
            <Field
              label="Main image URL / local path"
              value={draft.image}
              onChange={value => updateField("image", value)}
            />
            <UploadButton
              label="Upload main image"
              pending={upload.isPending}
              onChange={files => uploadFiles(files, "main")}
            />
          </div>
          <div className="md:col-span-2 grid gap-3">
            <TextArea
              label="Gallery image URLs (one per line)"
              value={draft.gallery}
              onChange={value => updateField("gallery", value)}
            />
            <UploadButton
              label="Add gallery images"
              multiple
              pending={upload.isPending}
              onChange={files => uploadFiles(files, "gallery")}
            />
          </div>
          <div className="md:col-span-2 rounded-xl bg-[#f7f5f0] p-3">
            <div className="flex gap-3 overflow-x-auto">
              {[draft.image, ...galleryPreview]
                .filter(Boolean)
                .map((src, index) => (
                  <img
                    key={`${src}-${index}`}
                    src={src}
                    alt=""
                    className="h-20 w-28 shrink-0 rounded-lg object-cover"
                    onError={event => {
                      event.currentTarget.style.opacity = "0.35";
                    }}
                  />
                ))}
            </div>
          </div>
          <TextArea
            label="Description"
            value={draft.description}
            onChange={value => updateField("description", value)}
            className="md:col-span-2"
            rows={5}
          />
          <TextArea
            label="Amenities (one per line)"
            value={draft.amenities}
            onChange={value => updateField("amenities", value)}
            rows={5}
          />
          <div className="grid gap-3 rounded-xl border border-[#eee9e0] p-4">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#ad8436]">
              Card flags
            </p>
            <Check
              label="Featured"
              value={draft.featured}
              onChange={value => updateField("featured", value)}
            />
            <Check
              label="Verified"
              value={draft.verified}
              onChange={value => updateField("verified", value)}
            />
            <Check
              label="Short term"
              value={draft.shortTerm}
              onChange={value => updateField("shortTerm", value)}
            />
            <Check
              label="Urgent"
              value={draft.urgent}
              onChange={value => updateField("urgent", value)}
            />
            <Check
              label="Ready"
              value={draft.ready}
              onChange={value => updateField("ready", value)}
            />
            <Check
              label="Off plan"
              value={draft.offPlan}
              onChange={value => updateField("offPlan", value)}
            />
          </div>
          <Field
            label="Subtype"
            value={draft.subtype}
            onChange={value => updateField("subtype", value)}
          />
          <Field
            label="Development ID"
            type="number"
            value={draft.developmentId}
            onChange={value => updateField("developmentId", value)}
          />
          <Field
            label="Video URL"
            value={draft.videoUrl}
            onChange={value => updateField("videoUrl", value)}
          />
          <Field
            label="Virtual tour URL"
            value={draft.tourUrl}
            onChange={value => updateField("tourUrl", value)}
          />
        </div>
      </form>
    </div>
  );
}

function UploadButton({
  label,
  multiple = false,
  pending,
  onChange,
}: {
  label: string;
  multiple?: boolean;
  pending: boolean;
  onChange: (files: FileList | null) => void;
}) {
  return (
    <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border border-[#d9c59a] bg-[#fffaf0] px-3 py-2 text-xs font-semibold text-[#8d6a2d] hover:bg-[#fff4d9]">
      <Upload size={14} />
      {pending ? "Uploading…" : label}
      <input
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        multiple={multiple}
        disabled={pending}
        onChange={event => {
          onChange(event.target.files);
          event.currentTarget.value = "";
        }}
        className="sr-only"
      />
    </label>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={`text-xs font-semibold text-[#53616d] ${className}`}>
      {label}
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={event => onChange(event.target.value)}
        className="mt-2 h-11 w-full rounded-xl border border-[#e7e2d9] bg-white px-3 text-sm font-normal outline-none focus:border-[#c7a455]"
        required={
          label !== "Card label / tag" &&
          label !== "Floor area" &&
          label !== "Land size" &&
          label !== "Subtype" &&
          label !== "Development ID" &&
          label !== "Video URL" &&
          label !== "Virtual tour URL"
        }
      />
    </label>
  );
}
function TextArea({
  label,
  value,
  onChange,
  rows = 4,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  className?: string;
}) {
  return (
    <label className={`text-xs font-semibold text-[#53616d] ${className}`}>
      {label}
      <textarea
        value={value}
        rows={rows}
        onChange={event => onChange(event.target.value)}
        className="mt-2 w-full rounded-xl border border-[#e7e2d9] bg-white px-3 py-3 text-sm font-normal outline-none focus:border-[#c7a455]"
      />
    </label>
  );
}
function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label className="text-xs font-semibold text-[#53616d]">
      {label}
      <select
        value={value}
        onChange={event => onChange(event.target.value)}
        className="mt-2 h-11 w-full rounded-xl border border-[#e7e2d9] bg-white px-3 text-sm font-normal outline-none focus:border-[#c7a455]"
      >
        {options.map(option => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}
function Check({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm font-medium text-[#52616c]">
      <input
        type="checkbox"
        checked={value}
        onChange={event => onChange(event.target.checked)}
        className="h-4 w-4 accent-[#0b1f33]"
      />
      {label}
    </label>
  );
}

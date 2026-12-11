import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Field } from '@/components/shared/Field'
import { FormAlert } from '@/components/shared/FormAlert'
import { GstRateSelect } from '@/components/shared/inputs/GstRateSelect'
import { NativeSelect } from '@/components/shared/inputs/NativeSelect'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { categoriesQuery, type Category } from '@/features/catalogue/api'
import { formError } from '@/lib/api/forms'
import { unitsQuery } from '@/lib/api/reference'
import { useSaveItem, type Item } from './api'
import { autoName, emptyItem, itemSchema, toItemInput, type ItemValues } from './item-form'

/**
 * Create an item without leaving the purchase screen. It is created with no
 * opening stock: the purchase it is added to brings the stock in.
 */
export function QuickItemDialog({
  initialName,
  onClose,
  onCreated,
}: {
  initialName: string
  onClose: () => void
  onCreated: (item: Item) => void
}) {
  const categories = useQuery(categoriesQuery())
  const [categoryId, setCategoryId] = useState<number>()
  const active = (categories.data ?? []).filter((c) => c.is_active)
  const category = active.find((c) => c.id === categoryId)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New item</DialogTitle>
          <DialogDescription>
            The item is added to Inventory with no stock; this purchase brings the stock in.
          </DialogDescription>
        </DialogHeader>
        <Field label="Category">
          <NativeSelect
            autoFocus
            value={categoryId ?? ''}
            onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : undefined)}
          >
            <option value="">Choose a category</option>
            {active.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {category ? (
          <QuickItemForm
            key={category.id}
            category={category}
            initialName={initialName}
            onClose={onClose}
            onCreated={onCreated}
          />
        ) : (
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}

function QuickItemForm({
  category,
  initialName,
  onClose,
  onCreated,
}: {
  category: Category
  initialName: string
  onClose: () => void
  onCreated: (item: Item) => void
}) {
  const save = useSaveItem()
  const units = useQuery(unitsQuery())
  const [alert, setAlert] = useState<string | null>(null)
  const schema = useMemo(() => itemSchema(category), [category])
  const form = useForm<ItemValues>({
    resolver: zodResolver(schema),
    // No locations: no opening-stock rows, so nothing is counted twice.
    defaultValues: { ...emptyItem(category, []), name: initialName },
  })
  const e = form.formState.errors
  const values = form.watch()
  const attrs = [...(category.attributes ?? [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  )
  const allowedUnits = category.units?.length
    ? category.units.flatMap((u) => (u.unit ? [u.unit] : []))
    : (units.data ?? [])
  const preview = autoName(category, values.attributes)

  const onSubmit = form.handleSubmit(async (v) => {
    setAlert(null)
    try {
      const item = await save.mutateAsync({ body: toItemInput(v, category) })
      toast.success(`${item.name} added to Inventory`)
      onCreated(item)
    } catch (err) {
      setAlert(
        formError(err, form.setError, {
          duplicateField: 'name',
          duplicateMessage: 'An item with the same category and attributes already exists',
        }),
      )
    }
  })

  return (
    <form
      onSubmit={(ev) => {
        // The dialog sits inside the purchase form: keep this submit to itself.
        ev.stopPropagation()
        void onSubmit(ev)
      }}
      noValidate
      className="grid gap-3"
    >
      <FormAlert message={alert} />
      {attrs.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {attrs.map((a) => (
            <Field
              key={a.code}
              label={
                <>
                  {a.label}
                  {a.value_unit && (
                    <span className="font-normal text-ink-muted"> ({a.value_unit})</span>
                  )}
                  {!a.is_required && (
                    <span className="font-normal text-ink-muted"> · optional</span>
                  )}
                </>
              }
              error={e.attributes?.[a.code]?.message}
            >
              {a.data_type === 'select' ? (
                <NativeSelect {...form.register(`attributes.${a.code}`)}>
                  <option value="">Choose</option>
                  {a.options?.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </NativeSelect>
              ) : (
                <Input
                  inputMode={a.data_type === 'number' ? 'decimal' : undefined}
                  {...form.register(`attributes.${a.code}`)}
                />
              )}
            </Field>
          ))}
        </div>
      )}
      <Field
        label="Item name"
        error={e.name?.message}
        hint={preview ? <>Leave blank to use “{preview}”.</> : undefined}
      >
        <Input placeholder={preview || undefined} {...form.register('name')} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="HSN" error={e.hsn_code?.message}>
          <Input inputMode="numeric" className="code" {...form.register('hsn_code')} />
        </Field>
        <Field label="GST rate" error={e.gst_rate?.message}>
          <GstRateSelect {...form.register('gst_rate')} />
        </Field>
        <Field label="Base unit" error={e.base_unit_id?.message}>
          <NativeSelect {...form.register('base_unit_id')}>
            <option value="">Choose</option>
            {allowedUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.symbol})
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <p className="text-sm text-ink-muted">
        Other units and a reorder level can be added later from the item page.
      </p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          Add item
        </Button>
      </DialogFooter>
    </form>
  )
}

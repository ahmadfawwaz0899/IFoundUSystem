import { useState } from 'react'
import { ChevronsUpDown, MapPin, MapPinPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { CAMPUS_PLACES, PLACE_GROUPS, type CampusPlace } from '@/lib/campusPlaces'
import { cn } from '@/lib/utils'

export type PlaceSelection =
  | { kind: 'place'; place: CampusPlace }
  | { kind: 'other' }
  | null

interface PlacePickerProps {
  id?: string
  value: PlaceSelection
  onChange: (next: PlaceSelection) => void
  invalid?: boolean
  describedBy?: string
}

const OTHER_VALUE = '__other_place__'

export function PlacePicker({ id, value, onChange, invalid, describedBy }: PlacePickerProps) {
  const [open, setOpen] = useState(false)

  const triggerText =
    value?.kind === 'place'
      ? value.place.name
      : value?.kind === 'other'
        ? 'Other place (not in the list)'
        : 'Choose a place'

  const hasSelection = value !== null

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-11 w-full justify-between rounded-xl px-3 font-normal',
            !hasSelection && 'text-muted-foreground',
          )}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            <MapPin className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{triggerText}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground opacity-70" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="w-(--radix-popover-trigger-width) rounded-xl p-0"
      >
        <Command>
          <CommandInput
            autoFocus
            placeholder="Search place (e.g. KICT, perpustakaan, masjid)…"
            className="text-base sm:text-sm"
          />

          <CommandList className="max-h-[min(300px,42dvh)]">
            <CommandEmpty className="py-4 text-xs text-muted-foreground">
              No matching IIUM place found. Choose &ldquo;Other place&rdquo; below.
            </CommandEmpty>

            {PLACE_GROUPS.map((group) => {
              const places = CAMPUS_PLACES.filter((p) => p.group === group)
              return (
                <CommandGroup key={group} heading={group}>
                  {places.map((place) => {
                    const selected = value?.kind === 'place' && value.place.id === place.id
                    return (
                      <CommandItem
                        key={place.id}
                        value={place.name}
                        keywords={place.aliases}
                        data-checked={selected}
                        onSelect={() => {
                          onChange({ kind: 'place', place })
                          setOpen(false)
                        }}
                        className="min-h-11 cursor-pointer rounded-lg px-2.5"
                      >
                        <MapPin className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{place.name}</span>
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
              )
            })}

            <CommandSeparator alwaysRender />

            {/* Always visible at the bottom, even when search matches nothing */}
            <CommandGroup forceMount>
              <CommandItem
                forceMount
                value={OTHER_VALUE}
                data-checked={value?.kind === 'other'}
                onSelect={() => {
                  onChange({ kind: 'other' })
                  setOpen(false)
                }}
                className="min-h-11 cursor-pointer rounded-lg px-2.5 font-medium text-primary"
              >
                <MapPinPlus className="size-4 shrink-0 text-primary" />
                <span>Other place (not in the list)</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

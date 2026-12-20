<script setup lang="ts">
import type { SliderRootEmits, SliderRootProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack, useForwardPropsEmits } from 'reka-ui'
import { computed } from 'vue'
import { cn } from '@/lib/utils'

const props = defineProps<SliderRootProps & {
  class?: HTMLAttributes['class']
  ariaLabel?: string
  ariaLabelledby?: string
  ariaValuetext?: string
}>()

const emits = defineEmits<SliderRootEmits>()

const delegatedProps = reactiveOmit(props, 'class', 'ariaLabel', 'ariaLabelledby', 'ariaValuetext')

const forwarded = useForwardPropsEmits(delegatedProps, emits)

const thumbValues = computed(() => {
  if (props.modelValue && props.modelValue.length > 0)
    return props.modelValue
  if (props.defaultValue && props.defaultValue.length > 0)
    return props.defaultValue
  return [props.min ?? 0]
})
</script>

<template>
  <SliderRoot
    data-slot="slider"
    v-bind="forwarded"
    :class="cn(
      'relative flex w-full touch-none select-none items-center data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
      props.class,
    )"
  >
    <SliderTrack
      data-slot="slider-track"
      class="relative grow cursor-pointer overflow-hidden rounded-full bg-foreground/15 data-[disabled]:cursor-not-allowed dark:bg-white/15 data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
    >
      <SliderRange
        data-slot="slider-range"
        class="absolute bg-emerald-600 dark:bg-emerald-500 data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
      />
    </SliderTrack>
    <SliderThumb
      v-for="(_, index) in thumbValues"
      :key="index"
      data-slot="slider-thumb"
      :aria-label="props.ariaLabel"
      :aria-labelledby="props.ariaLabelledby"
      :aria-valuetext="props.ariaValuetext"
      class="block size-4 shrink-0 cursor-grab rounded-full border border-emerald-600 bg-background shadow-sm ring-emerald-500/35 transition-[color,box-shadow] hover:ring-4 focus-visible:ring-4 focus-visible:outline-none active:cursor-grabbing data-[disabled]:pointer-events-none data-[disabled]:cursor-not-allowed dark:border-emerald-400"
    />
  </SliderRoot>
</template>

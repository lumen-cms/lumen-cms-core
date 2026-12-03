import type {
  ImageStoryblok,
  SwiperItemStoryblok
} from '../../../typings/generated/components-schema'
import { LmComponentRender } from '../../../components/CoreComponents'
import type { TravelSectionProps } from './travelSectionContent'

export function TravelGallery({
  content
}: Pick<TravelSectionProps, 'content'>) {
  const swiperItems: SwiperItemStoryblok[] = (content.file_storybloks || [])
    .filter((i) => i.url_new)
    .map((item): SwiperItemStoryblok => ({
      _uid: `image_list_item${item.id}`,
      component: 'swiper_item',
      body: [
        {
          component: 'image',
          _uid: item.url_new,
          source: item.url_new,
          border_radius: '8px'
        } as ImageStoryblok
      ]
    }))
  if (!swiperItems.length) return null
  return (
    <LmComponentRender
      content={{
        _uid: 'image-list',
        component: 'section',
        max_width: 'none',
        body: [
          {
            component: 'swiper',
            _uid: 'wiperxxs',
            body: swiperItems,
            theme_color: 'primary.main',
            slides_per_view: 'auto',
            center_insufficient_slides: true,
            autoslide_duration: '4000',
            property: ['hide_pagination'],
            space_between_slides: '20'
          }
        ]
      }}
    />
  )
}

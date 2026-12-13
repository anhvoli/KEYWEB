import { CatalogSection } from '../features/catalog/CatalogSection'
import { FaqSection } from '../features/home/FaqSection'
import { FeaturedProducts } from '../features/home/FeaturedProducts'
import { UtilitiesSection } from '../features/home/UtilitiesSection'
import { PricingSection } from '../features/pricing/PricingSection'
import { ProfileDemo } from '../features/profile-demo/ProfileDemo'

export function HomePage() {
  return (
    <>
      <FeaturedProducts />
      <CatalogSection />
      <ProfileDemo />
      <UtilitiesSection />
      <PricingSection />
      <FaqSection />
    </>
  )
}

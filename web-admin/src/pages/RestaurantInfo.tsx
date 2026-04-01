/**
 * Restaurant Info Page
 * Manage restaurant information
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Building2, Save, MapPin, Phone, Mail, Globe } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import apiClient from '@/api/client'
import { SETTINGS } from '@/api/endpoints'
import type { Restaurant } from '@/types'

const restaurantSchema = z.object({
  name: z.string().min(1, 'Le nom est requis'),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email('Email invalide').optional().or(z.literal('')),
  website: z.string().url('URL invalide').optional().or(z.literal('')),
})

type RestaurantForm = z.infer<typeof restaurantSchema>

export function RestaurantInfo() {
  const queryClient = useQueryClient()

  const { data: restaurant, isLoading } = useQuery<Restaurant>({
    queryKey: ['restaurant-info'],
    queryFn: async () => {
      const response = await apiClient.get(SETTINGS.RESTAURANT_INFO)
      return response.data
    },
  })

  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<RestaurantForm>({
    resolver: zodResolver(restaurantSchema),
    values: restaurant,
  })

  const updateMutation = useMutation({
    mutationFn: async (data: RestaurantForm) => {
      return apiClient.put(SETTINGS.RESTAURANT_INFO, data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['restaurant-info'] })
    },
  })

  const onSubmit = (data: RestaurantForm) => {
    updateMutation.mutate(data)
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Informations du restaurant" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader
        title="Informations du restaurant"
        description="Gérez les informations de votre établissement"
        actions={
          <Button
            leftIcon={<Save className="h-4 w-4" />}
            onClick={handleSubmit(onSubmit)}
            isLoading={updateMutation.isPending}
            disabled={!isDirty}
          >
            Enregistrer
          </Button>
        }
      />

      <form className="space-y-6">
        {/* Basic Info */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              Informations générales
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Nom du restaurant"
              placeholder="Mon Restaurant"
              error={errors.name?.message}
              {...register('name')}
            />
          </CardContent>
        </Card>

        {/* Contact */}
        <Card>
          <CardHeader>
            <CardTitle>Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Adresse"
              placeholder="123 Rue du Commerce"
              leftIcon={<MapPin className="h-4 w-4" />}
              {...register('address')}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Téléphone"
                placeholder="+221 77 123 45 67"
                leftIcon={<Phone className="h-4 w-4" />}
                {...register('phone')}
              />
              <Input
                label="Email"
                type="email"
                placeholder="contact@restaurant.com"
                leftIcon={<Mail className="h-4 w-4" />}
                error={errors.email?.message}
                {...register('email')}
              />
            </div>
            <Input
              label="Site web"
              placeholder="https://www.restaurant.com"
              leftIcon={<Globe className="h-4 w-4" />}
              error={errors.website?.message}
              {...register('website')}
            />
          </CardContent>
        </Card>

        {/* Logo */}
        <Card>
          <CardHeader>
            <CardTitle>Logo</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-6">
              <div className="w-24 h-24 rounded-xl bg-slate-100 flex items-center justify-center">
                {restaurant?.logo ? (
                  <img
                    src={restaurant.logo}
                    alt="Logo"
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : (
                  <Building2 className="h-12 w-12 text-slate-400" />
                )}
              </div>
              <div>
                <Button variant="outline" type="button">
                  Changer le logo
                </Button>
                <p className="text-sm text-slate-500 mt-2">
                  JPG, PNG ou SVG. Max 2MB.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </form>
    </motion.div>
  )
}

export default RestaurantInfo

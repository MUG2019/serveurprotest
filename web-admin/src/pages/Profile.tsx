/**
 * Profile Page
 * View and edit user profile
 */

import { motion } from 'framer-motion'
import { User, Mail, Shield, Calendar, Key } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { formatDateTime, getInitials } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'

const roleLabels: Record<string, string> = {
  admin: 'Administrateur',
  manager: 'Manager',
  server: 'Serveur',
  kitchen: 'Cuisine',
  cashier: 'Caissier',
}

export function Profile() {
  const navigate = useNavigate()
  const { user } = useAuthStore()

  if (!user) {
    return null
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6"
    >
      <PageHeader title="Mon profil" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile Card */}
        <Card className="lg:col-span-1">
          <CardContent className="flex flex-col items-center text-center py-8">
            <div className="w-24 h-24 rounded-full bg-slate-800 flex items-center justify-center mb-4">
              <span className="text-3xl font-bold text-white">
                {getInitials(user.name)}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">{user.name}</h2>
            <p className="text-slate-500">@{user.username}</p>
            <Badge variant="success" className="mt-2">
              {roleLabels[user.role] || user.role}
            </Badge>
          </CardContent>
        </Card>

        {/* Details */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Informations du compte</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3 py-3 border-b border-slate-100">
                <div className="p-2 rounded-lg bg-slate-100">
                  <User className="h-5 w-5 text-slate-600" />
                </div>
                <div>
                  <p className="text-sm text-slate-500">Nom complet</p>
                  <p className="font-medium text-slate-900">{user.name}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 py-3 border-b border-slate-100">
                <div className="p-2 rounded-lg bg-slate-100">
                  <Mail className="h-5 w-5 text-slate-600" />
                </div>
                <div>
                  <p className="text-sm text-slate-500">Nom d'utilisateur</p>
                  <p className="font-medium text-slate-900">{user.username}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 py-3 border-b border-slate-100">
                <div className="p-2 rounded-lg bg-slate-100">
                  <Shield className="h-5 w-5 text-slate-600" />
                </div>
                <div>
                  <p className="text-sm text-slate-500">Rôle</p>
                  <p className="font-medium text-slate-900">
                    {roleLabels[user.role] || user.role}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 py-3">
                <div className="p-2 rounded-lg bg-slate-100">
                  <Calendar className="h-5 w-5 text-slate-600" />
                </div>
                <div>
                  <p className="text-sm text-slate-500">Compte créé le</p>
                  <p className="font-medium text-slate-900">
                    {formatDateTime(user.createdAt)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Security */}
          <Card>
            <CardHeader>
              <CardTitle>Sécurité</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-slate-100">
                    <Key className="h-5 w-5 text-slate-600" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900">Mot de passe</p>
                    <p className="text-sm text-slate-500">
                      Dernière modification il y a plus de 30 jours
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => navigate('/change-password')}
                >
                  Modifier
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </motion.div>
  )
}

export default Profile

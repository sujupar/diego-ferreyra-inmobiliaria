'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { Card, CardContent } from '@/components/ui/card'
import { formatMoney, operationLabel, propertyTypeLabel } from '@/lib/properties/detail-view'
import { commercialStatusDef } from '@/lib/properties/commercial-status'
import { PropertyCommercialStatusCard } from '../PropertyCommercialStatusCard'
import { BotonGenerarDescripcion } from '../../descripcion/BotonGenerarDescripcion'
import { PropertyDetailsEditor } from '../PropertyDetailsEditor'
import { AvisosDesincronizados } from '../../portales/AvisosDesincronizados'
import { AptosEnConflicto } from '../../portales/AptosEnConflicto'
import { PropertyLocationEditor } from '../PropertyLocationEditor'
import { leerRefArgenprop } from '@/lib/properties/location-selection'

// Leaflet toca `window`: fuera del render de servidor.
const PropertyLocationMap = dynamic(
  () => import('../PropertyLocationMap').then(m => m.PropertyLocationMap),
  { ssr: false, loading: () => <div className="h-[260px] w-full rounded-2xl border bg-muted/40" /> },
)

export interface OverviewProperty {
  id: string
  commercial_status?: string | null
  sold_price?: number | null
  sold_currency?: string | null
  sold_at?: string | null
  address: string
  neighborhood: string
  city: string
  province?: string | null
  location_refs?: unknown
  property_type: string
  operation_type?: string | null
  title?: string | null
  apto_credito?: boolean | null
  apto_profesional?: boolean | null
  description?: string | null
  amenities?: unknown
  expensas?: number | null
  floor?: number | null
  age?: number | null
  // Los mide el panel "Modificar ficha". La grilla de specs las recibe ya
  // formateadas por `specs`, por eso antes no hacían falta acá.
  rooms?: number | null
  bedrooms?: number | null
  bathrooms?: number | null
  garages?: number | null
  covered_area?: number | null
  total_area?: number | null
  asking_price: number
  currency: string
  commission_percentage: number
  contract_start_date?: string | null
  contract_end_date?: string | null
  origin?: string | null
  latitude?: number | null
  longitude?: number | null
}

/** `amenities` es jsonb: puede llegar como array, como objeto de banderas o null. */
function amenityList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((a): a is string => typeof a === 'string' && a.trim() !== '')
  if (raw && typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>)
      .filter(([, v]) => v === true)
      .map(([k]) => k.replace(/_/g, ' '))
  }
  return []
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card px-3 py-2.5">
      <p className="eyebrow">{label}</p>
      <p className="font-medium text-sm mt-0.5">{value}</p>
    </div>
  )
}

export function OverviewTab({ property, isAbogado, onChanged }: { property: OverviewProperty; isAbogado: boolean; onChanged: () => void }) {
  // Cada cambio de la ficha (o cierre del cuadro de avisos) vuelve a leer la franja.
  const [version, setVersion] = useState(0)
  const cambioEnFicha = () => { setVersion(v => v + 1); onChanged() }
  const amenities = amenityList(property.amenities)
  const hasCoords = property.latitude != null && property.longitude != null

  // "Tipo" es editable (puede quedar mal cargado) — se muestra como editor abajo,
  // salvo para el abogado que lo ve de solo lectura.
  const specs: Array<{ label: string; value: string }> = [
    { label: 'Operación', value: operationLabel(property.operation_type).replace(/^en /, '') },
  ]
  if (property.floor != null) specs.push({ label: 'Piso', value: property.floor === 0 ? 'PB' : `${property.floor}º` })
  if (property.age) specs.push({ label: 'Antigüedad', value: `${property.age} año${property.age === 1 ? '' : 's'}` })
  if (property.expensas) specs.push({ label: 'Expensas', value: formatMoney(property.expensas, 'ARS') })

  return (
    <div className="space-y-8">
      {/* El abogado no ve ni toca datos comerciales ni los avisos. */}
      {!isAbogado && <AptosEnConflicto propertyId={property.id} ficha={{ apto_credito: property.apto_credito, apto_profesional: property.apto_profesional }} />}
      {!isAbogado && <AvisosDesincronizados propertyId={property.id} onChanged={cambioEnFicha} refrescar={`${version}|${property.property_type}|${property.operation_type}|${property.asking_price}|${property.currency}`} />}

      {!isAbogado && (
        <PropertyCommercialStatusCard
          propertyId={property.id}
          current={commercialStatusDef(property.commercial_status).key}
          currency={property.currency}
          soldPrice={property.sold_price ?? null}
          soldCurrency={property.sold_currency ?? null}
          soldAt={property.sold_at ?? null}
          onChanged={onChanged}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6">
        <section>
          <p className="eyebrow">La propiedad</p>
          <h2 className="display text-xl mt-1 mb-3">Descripción</h2>
          {property.description ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-muted-foreground">
              {property.description}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground italic">
              Esta propiedad todavía no tiene descripción cargada.
            </p>
          )}
          {/*
            El botón está SIEMPRE (no solo cuando falta la descripción): muchas
            descripciones viejas son malas y el dueño pidió poder regenerarlas
            con el método de Diego (2026-09-19). No pisa nada de un clic: abre
            una vista previa y solo guarda lo que la persona acepta.

            El abogado queda afuera: no participa de la difusión (la ruta
            igual le responde 403).
          */}
          {!isAbogado && (
            <div className="mt-4">
              <BotonGenerarDescripcion
                propertyId={property.id}
                tieneDescripcion={!!property.description?.trim()}
                onGuardado={() => onChanged()}
              />
            </div>
          )}
        </section>

        <section>
          <p className="eyebrow">Ficha</p>
          <h2 className="display text-xl mt-1 mb-3">Características</h2>
          <div className="grid grid-cols-2 gap-2">
            <Spec label="Tipo" value={propertyTypeLabel(property.property_type)} />
            {specs.map(s => <Spec key={s.label} label={s.label} value={s.value} />)}
          </div>

          {amenities.length > 0 && (
            <div className="mt-4">
              <p className="eyebrow mb-2">Amenities</p>
              <div className="flex flex-wrap gap-1.5">
                {amenities.map(a => (
                  <span key={a} className="rounded-full border bg-card px-3 py-1 text-xs capitalize">{a}</span>
                ))}
              </div>
            </div>
          )}

          {!isAbogado && (
            <Card className="mt-4">
              <CardContent className="py-4">
                <p className="eyebrow mb-3">Datos comerciales</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                  <span className="text-muted-foreground">Precio</span>
                  <span className="tabular-n font-medium">{formatMoney(property.asking_price, property.currency)}</span>
                  <span className="text-muted-foreground">Comisión</span>
                  <span className="tabular-n">{property.commission_percentage}%</span>
                  {property.contract_start_date && (<><span className="text-muted-foreground">Inicio contrato</span><span className="tabular-n">{property.contract_start_date}</span></>)}
                  {property.contract_end_date && (<><span className="text-muted-foreground">Fin contrato</span><span className="tabular-n">{property.contract_end_date}</span></>)}
                  {property.origin && (<><span className="text-muted-foreground">Origen</span><span className="capitalize">{property.origin}</span></>)}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Una sola puerta para corregir la ficha: tipo, operación, precio,
              características, contrato y descripción. Antes esto vivía repartido
              en editores sueltos y un cambio dejó de renderizar dos de ellos sin
              que se notara. */}
          {!isAbogado && (
            <PropertyDetailsEditor
              propertyId={property.id}
              valores={{
                title: property.title,
                apto_credito: property.apto_credito,
                apto_profesional: property.apto_profesional,
                property_type: property.property_type,
                operation_type: property.operation_type,
                asking_price: property.asking_price,
                currency: property.currency,
                commission_percentage: property.commission_percentage,
                contract_start_date: property.contract_start_date,
                contract_end_date: property.contract_end_date,
                rooms: property.rooms,
                bedrooms: property.bedrooms,
                bathrooms: property.bathrooms,
                garages: property.garages,
                covered_area: property.covered_area,
                total_area: property.total_area,
                age: property.age,
                floor: property.floor,
                expensas: property.expensas,
                description: property.description,
              }}
              onChanged={cambioEnFicha}
            />
          )}
        </section>
      </div>

      <section>
        <p className="eyebrow">Dónde está</p>
        <h2 className="display text-xl mt-1 mb-3">Ubicación</h2>
        {isAbogado ? (
          <p className="text-sm text-muted-foreground mb-3">
            {[property.address, property.neighborhood, property.city, property.province].filter(Boolean).join(' · ')}
          </p>
        ) : (
          <PropertyLocationEditor
            propertyId={property.id}
            address={property.address}
            neighborhood={property.neighborhood}
            city={property.city}
            province={property.province ?? null}
            elegidaDelCatalogo={leerRefArgenprop(property.location_refs ?? null) !== null}
            onChanged={onChanged}
          />
        )}
        {hasCoords ? (
          <PropertyLocationMap lat={property.latitude!} lng={property.longitude!} label={property.address} />
        ) : (
          <p className="text-sm text-muted-foreground italic">
            Esta propiedad todavía no tiene ubicación precisa cargada.
          </p>
        )}
      </section>
    </div>
  )
}

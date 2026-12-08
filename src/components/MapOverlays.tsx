import { useEffect, useRef } from 'react';
import { useMap } from '@vis.gl/react-google-maps';
import type { Coordinates } from '../types/anchor';

interface MapCircleProps {
  center: Coordinates;
  radius: number;
  strokeColor: string;
  strokeOpacity?: number;
  strokeWeight?: number;
  fillColor: string;
  fillOpacity?: number;
  clickable?: boolean;
  zIndex?: number;
}

/**
 * Imperative google.maps.Circle wrapper stored safely in useRef.
 */
export function MapCircle({
  center,
  radius,
  strokeColor,
  strokeOpacity = 0.9,
  strokeWeight = 2,
  fillColor,
  fillOpacity = 0.14,
  clickable = false,
  zIndex = 1,
}: MapCircleProps) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map) return;
    const circle = new google.maps.Circle({
      map,
      center,
      radius,
      strokeColor,
      strokeOpacity,
      strokeWeight,
      fillColor,
      fillOpacity,
      clickable,
      zIndex,
    });
    circleRef.current = circle;

    return () => {
      circle.setMap(null);
      circleRef.current = null;
    };
    // Only instantiate once per map instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  useEffect(() => {
    const circle = circleRef.current;
    if (!circle) return;
    circle.setOptions({
      center: { lat: center.lat, lng: center.lng },
      radius,
      strokeColor,
      strokeOpacity,
      strokeWeight,
      fillColor,
      fillOpacity,
      clickable,
      zIndex,
    });
  }, [
    center.lat,
    center.lng,
    radius,
    strokeColor,
    strokeOpacity,
    strokeWeight,
    fillColor,
    fillOpacity,
    clickable,
    zIndex,
  ]);

  return null;
}

interface MapPolylineProps {
  path: Coordinates[];
  strokeColor: string;
  strokeOpacity?: number;
  strokeWeight?: number;
  dashed?: boolean;
  zIndex?: number;
}

/**
 * Imperative google.maps.Polyline wrapper stored safely in useRef.
 */
export function MapPolyline({
  path,
  strokeColor,
  strokeOpacity = 0.85,
  strokeWeight = 2,
  dashed = false,
  zIndex = 2,
}: MapPolylineProps) {
  const map = useMap();
  const polyRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map) return;
    const poly = new google.maps.Polyline({
      map,
      path,
      clickable: false,
      zIndex,
    });
    polyRef.current = poly;

    return () => {
      poly.setMap(null);
      polyRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  useEffect(() => {
    const poly = polyRef.current;
    if (!poly) return;

    if (dashed) {
      poly.setOptions({
        path,
        strokeColor,
        strokeOpacity: 0,
        strokeWeight,
        zIndex,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity,
              strokeColor,
              scale: strokeWeight + 1,
            },
            offset: '0',
            repeat: '12px',
          },
        ],
      });
    } else {
      poly.setOptions({
        path,
        strokeColor,
        strokeOpacity,
        strokeWeight,
        zIndex,
        icons: [],
      });
    }
  }, [path, strokeColor, strokeOpacity, strokeWeight, dashed, zIndex]);

  return null;
}

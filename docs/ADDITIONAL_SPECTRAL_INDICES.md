# 🌿 Additional Sentinel-2 Spectral Indices

## Available Bands
You currently have access to these Sentinel-2 bands:
- **B2 (Blue)**: 490nm
- **B3 (Green)**: 560nm  
- **B4 (Red)**: 665nm
- **B8 (NIR)**: 842nm
- **B11 (SWIR1)**: 1610nm
- **B12 (SWIR2)**: 2190nm

## Additional Indices You Can Calculate

### 1. **EVI (Enhanced Vegetation Index)**
```
Formula: EVI = 2.5 × ((NIR - Red) / (NIR + 6 × Red - 7.5 × Blue + 1))
Bands: B8 (NIR), B4 (Red), B2 (Blue)
Range: [-1, 1]
Purpose: Better vegetation detection in dense canopies, reduces atmospheric and soil effects
```
**Advantages**: Less saturation than NDVI in high biomass areas, better sensitivity to vegetation changes

---

### 2. **SAVI (Soil-Adjusted Vegetation Index)**
```
Formula: SAVI = ((NIR - Red) / (NIR + Red + L)) × (1 + L)
Bands: B8 (NIR), B4 (Red)
Range: [-1, 1]
L factor: Typically 0.5 (adjustable: 0 for dense vegetation, 1 for sparse)
Purpose: Accounts for soil brightness in sparse vegetation areas
```
**Advantages**: Better for arid/semi-arid regions with sparse vegetation

---

### 3. **GNDVI (Green Normalized Difference Vegetation Index)**
```
Formula: GNDVI = (NIR - Green) / (NIR + Green)
Bands: B8 (NIR), B3 (Green)
Range: [-1, 1]
Purpose: More sensitive to chlorophyll content than NDVI
```
**Advantages**: Better for early growth stages, less affected by soil background

---

### 4. **MNDWI (Modified Normalized Difference Water Index)**
```
Formula: MNDWI = (Green - SWIR1) / (Green + SWIR1)
Bands: B3 (Green), B11 (SWIR1)
Range: [-1, 1]
Purpose: Better water detection, suppresses built-up and vegetation noise
```
**Advantages**: Superior to NDWI for water body extraction, especially in urban areas

---

### 5. **NBR (Normalized Burn Ratio)**
```
Formula: NBR = (NIR - SWIR2) / (NIR + SWIR2)
Bands: B8 (NIR), B12 (SWIR2)
Range: [-1, 1]
Purpose: Burned area detection and fire severity assessment
```
**Applications**: 
- Fire damage assessment
- Post-fire recovery monitoring
- dNBR (difference NBR) for before/after comparison

---

### 6. **MSAVI (Modified Soil-Adjusted Vegetation Index)**
```
Formula: MSAVI = (2 × NIR + 1 - sqrt((2 × NIR + 1)² - 8 × (NIR - Red))) / 2
Bands: B8 (NIR), B4 (Red)
Range: [-1, 1]
Purpose: Improved SAVI that automatically adjusts soil factor
```
**Advantages**: No need to manually set L factor, better performance

---

### 7. **GCI (Green Chlorophyll Index)**
```
Formula: GCI = (NIR / Green) - 1
Bands: B8 (NIR), B3 (Green)
Range: [-1, ∞]
Purpose: Estimates chlorophyll content, good for crop monitoring
```
**Advantages**: Simple ratio index, correlates well with leaf chlorophyll

---

### 8. **EVI2 (Two-Band Enhanced Vegetation Index)**
```
Formula: EVI2 = 2.5 × ((NIR - Red) / (NIR + 2.4 × Red + 1))
Bands: B8 (NIR), B4 (Red)
Range: [-1, 1]
Purpose: Simplified EVI without blue band
```
**Advantages**: Works when blue band unavailable, performs similarly to EVI

---

### 9. **NDSI (Normalized Difference Snow Index)**
```
Formula: NDSI = (Green - SWIR1) / (Green + SWIR1)
Bands: B3 (Green), B11 (SWIR1)
Range: [-1, 1]
Purpose: Snow and ice detection
```
**Note**: Same formula as MNDWI but different interpretation
**Applications**: Snow cover mapping, glacier monitoring

---

### 10. **BSI (Bare Soil Index)**
```
Formula: BSI = ((Red + SWIR1) - (NIR + Blue)) / ((Red + SWIR1) + (NIR + Blue))
Bands: B2 (Blue), B4 (Red), B8 (NIR), B11 (SWIR1)
Range: [-1, 1]
Purpose: Identifies bare soil and exposed areas
```
**Advantages**: Useful for erosion monitoring, construction site detection

---

### 11. **IBI (Index-Based Built-up Index)**
```
Formula: IBI = (2 × SWIR1 / (SWIR1 + NIR)) - (NIR / (NIR + Red)) - (Green / (Green + SWIR1)) / (2 × SWIR1 / (SWIR1 + NIR)) + (NIR / (NIR + Red)) + (Green / (Green + SWIR1))
Bands: B3 (Green), B4 (Red), B8 (NIR), B11 (SWIR1)
Range: [-1, 1]
Purpose: More accurate built-up area detection than NDBI
```
**Advantages**: Better discrimination between built-up and bare soil

---

### 12. **NDMI (Normalized Difference Moisture Index)**
```
Formula: NDMI = (NIR - SWIR1) / (NIR + SWIR1)
Bands: B8 (NIR), B11 (SWIR1)
Range: [-1, 1]
Purpose: Vegetation water content, drought stress detection
```
**Applications**: 
- Crop stress monitoring
- Fire risk assessment
- Drought early warning

---

### 13. **SIPI (Structure Insensitive Pigment Index)**
```
Formula: SIPI = (NIR - Blue) / (NIR - Red)
Bands: B2 (Blue), B4 (Red), B8 (NIR)
Range: [-∞, ∞]
Purpose: Carotenoid/chlorophyll ratio, plant stress indicator
```
**Advantages**: Less affected by canopy structure than other indices

---

### 14. **ARI (Anthocyanin Reflectance Index)**
```
Formula: ARI = (1 / Green) - (1 / NIR)
Bands: B3 (Green), B8 (NIR)
Range: [-∞, ∞]
Purpose: Anthocyanin content (plant stress, senescence)
```
**Applications**: Autumn foliage detection, plant stress monitoring

---

### 15. **WI (Water Index)**
```
Formula: WI = Green / NIR
Bands: B3 (Green), B8 (NIR)
Range: [0, ∞]
Purpose: Simple water detection index
```
**Advantages**: Simple ratio for quick water body identification

---

### 16. **NDCI (Normalized Difference Chlorophyll Index)**
```
Formula: NDCI = (Red - Green) / (Red + Green)
Bands: B3 (Green), B4 (Red)
Range: [-1, 1]
Purpose: Chlorophyll concentration in water bodies
```
**Applications**: Water quality monitoring, algal bloom detection

---

### 17. **DVI (Difference Vegetation Index)**
```
Formula: DVI = NIR - Red
Bands: B8 (NIR), B4 (Red)
Range: [-∞, ∞]
Purpose: Simple vegetation difference index
```
**Note**: Less common but useful for basic vegetation detection

---

### 18. **RVI (Ratio Vegetation Index)**
```
Formula: RVI = NIR / Red
Bands: B8 (NIR), B4 (Red)
Range: [0, ∞]
Purpose: Simple ratio for vegetation density
```
**Advantages**: Simplest vegetation index, good for dense vegetation

---

### 19. **CRI (Carotenoid Reflectance Index)**
```
Formula: CRI = (1 / Blue) - (1 / Green)
Bands: B2 (Blue), B3 (Green)
Range: [-∞, ∞]
Purpose: Carotenoid pigment content
```
**Applications**: Plant stress, senescence, nutritional status

---

### 20. **PRI (Photochemical Reflectance Index)**
```
Formula: PRI = (Green - Blue) / (Green + Blue)
Bands: B2 (Blue), B3 (Green)
Range: [-1, 1]
Purpose: Photosynthetic efficiency, light use efficiency
```
**Note**: Best calculated with specific bands (531nm), but approximation possible

---

## Recommended Priority Implementation

### High Priority (Most Useful)
1. **EVI** - Better vegetation index than NDVI for dense canopies
2. **MNDWI** - Improved water detection
3. **NBR** - Critical for fire monitoring
4. **MSAVI** - Better soil-adjusted vegetation index
5. **NDMI** - Drought and moisture monitoring

### Medium Priority (Specialized Applications)
6. **GNDVI** - Early crop growth monitoring
7. **BSI** - Bare soil and erosion detection
8. **IBI** - Improved urbanization detection
9. **GCI** - Chlorophyll content estimation
10. **NBR** derivatives - Fire severity mapping

### Low Priority (Research/Specialized)
11. **SIPI** - Plant stress research
12. **ARI** - Senescence monitoring
13. **CRI** - Nutritional status
14. **PRI** - Photosynthetic efficiency

---

## Implementation Notes

### Band Combinations Matrix
```
Index Category          | Required Bands
------------------------|------------------
Vegetation Indices      | NIR + Red (+ Blue/Green)
Water Indices           | Green + SWIR1/NIR
Soil Indices            | Multiple bands
Urban Indices           | SWIR1 + NIR + Red
Burn Indices            | NIR + SWIR2
```

### Performance Considerations
- Some indices require atmospheric correction for best results
- SWIR bands (B11, B12) have lower resolution (20m vs 10m)
- Consider resampling for consistent resolutions
- Cloud masking is critical for accurate results

### Validation
- Compare with ground truth data when available
- Cross-validate with existing indices
- Consider seasonal variations
- Account for regional differences

---

## Use Case Mapping

| Application | Recommended Indices |
|-------------|-------------------|
| Dense Forest Monitoring | EVI, MSAVI, GNDVI |
| Crop Health | GNDVI, GCI, NDMI, EVI |
| Water Bodies | MNDWI, NDWI, WI |
| Drought Monitoring | NDMI, NDVI, EVI |
| Fire Detection | NBR, dNBR |
| Urban Expansion | IBI, NDBI, BSI |
| Soil Mapping | BSI, SAVI |
| Water Quality | NDCI, MNDWI |


"""One-off generator for data/reviewed/ingredients.csv (kept for transparency; the CSV is the reviewed source).

Columns
  id, name, kind (perishable|pantry|frozen), aisle,
  afcd_id, match (exact|proxy), state (raw|dry|as_purchased),
  cooked_yield (cooked g per raw g, blank when eaten as purchased), yield_source,
  search (supermarket search term), mmc_aliases (MMC label names, lower case, |-separated),
  ldl_role, note
"""
import csv
from pathlib import Path

M, D, FV, RP, LG, OV, SC, HS, BK, NS, FZ, HF, LQ, BR = (
    "Meat", "Dairy and eggs", "Fruit and veg", "Rice and pasta", "Legumes and canned", "Oils and vinegar",
    "Sauces and condiments", "Herbs and spices", "Baking", "Nuts and seeds", "Frozen", "Health foods",
    "Liquor", "Bakery")
Y_MEAT = (0.75, "estimate: brief, typical moisture loss 25%; verify by weighing")
Y_RICE = (2.6, "estimate: brief; verify by weighing")
Y_PASTA = (2.3, "estimate: brief; verify by weighing")
Y_LEG = (2.4, "estimate: dried legumes absorb about 1.4x their weight; verify by weighing")
Y_GRAIN = (2.7, "estimate: quinoa/barley typical; verify by weighing")
N = (None, "")

R = [
# id, name, kind, aisle, afcd, match, state, yield, search, aliases, ldl_role, note
("chicken_breast","Chicken breast fillet","perishable",M,"F002594","exact","raw",Y_MEAT,"chicken breast fillets","chicken breast|skinless chicken breast|marinated chicken breast|chicken|australian chicken|\" chicken breast","lean_protein",""),
("chicken_thigh","Chicken thigh fillet","perishable",M,"F002806","exact","raw",Y_MEAT,"chicken thigh fillets","","",""),
("chicken_mince","Chicken mince","perishable",M,"F002739","exact","raw",Y_MEAT,"chicken mince","","lean_protein",""),
("beef_mince_regular","Beef mince, regular","perishable",M,"F000678","exact","raw",Y_MEAT,"beef mince","beef mince","swap_from","LDL-smart swaps to beef_mince_5star"),
("beef_mince_5star","Beef mince, 5 star (lean)","perishable",M,"F000666","exact","raw",Y_MEAT,"5 star beef mince","","lean_protein","AFCD 'lower fat' mince"),
("beef_diced_lean","Beef, lean diced (topside or round)","perishable",M,"F000561","exact","raw",Y_MEAT,"lean diced beef","beef|australian beef|angus beef|marinated beef","lean_protein",""),
("beef_chuck","Beef chuck, casserole","perishable",M,"F000527","exact","raw",Y_MEAT,"beef chuck steak","","swap_from","LDL-smart swaps to beef_diced_lean"),
("beef_strips","Beef stir-fry strips, lean","perishable",M,"F000931","exact","raw",Y_MEAT,"beef stir fry strips","beef strips","lean_protein",""),
("beef_rump","Beef rump steak","perishable",M,"F000739","exact","raw",Y_MEAT,"beef rump steak","","lean_protein",""),
("lamb_diced","Lamb, lean diced","perishable",M,"F004928","exact","raw",Y_MEAT,"lamb diced","","",""),
("pork_fillet","Pork fillet","perishable",M,"F006899","exact","raw",Y_MEAT,"pork fillet","","lean_protein",""),
("chorizo","Chorizo","perishable",M,"F008126","exact","raw",N,"chorizo","chorizo","swap_from","LDL-smart: lean meat plus smoked paprika and fennel"),
("bacon","Bacon, middle rasher","perishable",M,"F000228","exact","raw",N,"middle bacon rashers","bacon|beef rashers","swap_from",""),
("pepperoni","Pepperoni","perishable",M,"F007819","exact","as_purchased",N,"pepperoni","pepperoni","swap_from",""),
("eggs","Eggs, whole","perishable",D,"F003729","exact","raw",N,"free range eggs 12 pack","egg|whole egg powder","","Egg powder on MMC labels is treated as whole egg"),
("egg_whites","Egg whites","perishable",D,"F003706","exact","raw",N,"liquid egg whites","","lean_protein",""),
("tofu_firm","Tofu, firm","perishable",D,"F009176","exact","as_purchased",N,"firm tofu","tofu","legume",""),
("haloumi","Haloumi","perishable",D,"F002466","exact","as_purchased",N,"haloumi","haloumi","swap_from",""),
("parmesan","Parmesan","perishable",D,"F002479","exact","as_purchased",N,"parmesan cheese block","parmesan cheese","",""),
("cheddar","Cheddar","perishable",D,"F002414","exact","as_purchased",N,"tasty cheese block","cheddar cheese","swap_from","LDL-smart: halve or swap to parmesan"),
("mozzarella","Mozzarella","perishable",D,"F002472","exact","as_purchased",N,"mozzarella cheese","mozzarella cheese","swap_from",""),
("fetta","Fetta","perishable",D,"F002452","exact","as_purchased",N,"fetta cheese","fetta cheese","swap_from",""),
("cottage_cheese","Cottage cheese","perishable",D,"F002435","exact","as_purchased",N,"cottage cheese","cottage cheese","",""),
("ricotta","Ricotta","perishable",D,"F002488","exact","as_purchased",N,"ricotta","","",""),
("cream","Cream, thickened","perishable",D,"F003270","exact","as_purchased",N,"thickened cream","cream|pasteurised cream","swap_from","LDL-smart: light evaporated milk plus cornflour"),
("evap_milk_light","Evaporated milk, light","pantry",D,"F005580","exact","as_purchased",N,"light evaporated milk","","swap_to",""),
("milk","Milk, full cream","perishable",D,"F005634","exact","as_purchased",N,"full cream milk 2l","milk|milk solids","",""),
("milk_skim","Milk, skim","perishable",D,"F005637","exact","as_purchased",N,"skim milk 2l","skim milk powder","swap_to",""),
("sour_cream","Sour cream","perishable",D,"F003269","exact","as_purchased",N,"sour cream","sour cream|sour cream powder","swap_from","LDL-smart: high-protein yoghurt"),
("sour_cream_light","Sour cream, light","perishable",D,"F003267","exact","as_purchased",N,"light sour cream","light sour cream","swap_from",""),
("greek_yoghurt","Greek yoghurt, full fat","perishable",D,"F009694","proxy","as_purchased",N,"greek yoghurt","yoghurt","swap_from","AFCD has no Greek yoghurt; proxy is natural regular fat. Override with store NIP."),
("hp_yoghurt","High-protein yoghurt, plain","perishable",D,"F009809","proxy","as_purchased",N,"high protein yoghurt natural","high protein yoghurt","swap_to","Proxy is AFCD increased-protein flavoured yoghurt. Override with store NIP (e.g. YoPRO/Chobani)."),
("butter","Butter","perishable",D,"F001973","exact","as_purchased",N,"butter salted 250g","butter|herb & garlic butter|chipotle butter|clarified butter|margarine|vegan margarine","swap_from","LDL-smart: EVOO at 80% of weight"),
("evoo","Extra virgin olive oil","pantry",OV,"F006177","exact","as_purchased",N,"extra virgin olive oil 1l","olive oil","swap_to",""),
("canola_oil","Canola oil","pantry",OV,"F006159","exact","as_purchased",N,"canola oil","vegetable oil|canola oil|vegetable oils","",""),
("sunflower_oil","Sunflower oil","pantry",OV,"F006189","exact","as_purchased",N,"sunflower oil","sunflower oil","",""),
("sesame_oil","Sesame oil","pantry",OV,"F006187","exact","as_purchased",N,"sesame oil","sesame oil","",""),
("coconut_oil","Coconut oil","pantry",OV,"F006191","proxy","as_purchased",N,"coconut oil","coconut oil","swap_from","Proxy: AFCD vegetable oil understates saturated fat; override with store NIP."),
("coconut_cream","Coconut cream","pantry",LG,"F002982","exact","as_purchased",N,"coconut cream 400ml","coconut cream|coconut milk powder","swap_from","LDL-smart: light coconut milk"),
("coconut_milk_light","Coconut milk, light","pantry",LG,"F002990","exact","as_purchased",N,"light coconut milk 400ml","","swap_to",""),
("coconut_milk","Coconut milk","pantry",LG,"F002991","exact","as_purchased",N,"coconut milk 400ml","coconut milk","swap_from",""),
("basmati_rice","Basmati rice","pantry",RP,"F007682","proxy","dry",Y_RICE,"basmati rice 1kg","basmati rice","swap_from","AFCD has white rice only. LDL-smart: 30% red lentils"),
("brown_rice","Brown rice","pantry",RP,"F007648","exact","dry",Y_RICE,"brown rice 1kg","brown rice","",""),
("arborio_rice","Arborio rice","pantry",RP,"F007682","proxy","dry",(2.8,"estimate: risotto absorbs more liquid"),"arborio rice","arborio rice","",""),
("pasta_white","Pasta, white (penne, spirals, shells)","pantry",RP,"F006458","exact","dry",Y_PASTA,"penne pasta 500g","penne pasta|shell pasta|spiral pasta|spaghetti pasta|fettuccine|macaroni|lasagne sheets","swap_from","LDL-smart: wholemeal pasta"),
("pasta_wholemeal","Pasta, wholemeal","pantry",RP,"F006465","exact","dry",Y_PASTA,"wholemeal penne pasta","","swap_to",""),
("pasta_filled","Filled fresh pasta (ravioli or tortellini)","perishable",RP,"F006460","proxy","as_purchased",N,"beef ravioli fresh","beef ravioli|beef tortellini|spinach ricotta ravioli","","Proxy: fresh pasta; override with store NIP."),
("noodles_hokkien","Hokkien noodles","perishable",RP,"F006048","exact","as_purchased",N,"hokkien noodles","hokkien noodles|ramen noodles","",""),
("potato","Potato, washed","perishable",FV,"F007386","exact","raw",N,"washed potatoes 2kg","potato","",""),
("sweet_potato","Sweet potato","perishable",FV,"F009035","exact","raw",N,"sweet potato","sweet potato","",""),
("quinoa","Quinoa","pantry",RP,"F007598","exact","dry",Y_GRAIN,"quinoa","quinoa","fibre",""),
("oats","Rolled oats","pantry",RP,"F006143","exact","dry",N,"rolled oats 1kg","australian oats|toasted muesli","fibre",""),
("flour_plain","Plain flour","pantry",BK,"F004007","exact","dry",N,"plain flour 1kg","wheat flour","",""),
("flour_sr","Self-raising flour","pantry",BK,"F004009","exact","dry",N,"self raising flour 1kg","self raising flour","",""),
("cornflour","Cornflour","pantry",BK,"F003988","exact","dry",N,"cornflour","cornflour|thickener|corn starch|maize starch|modified corn starch|tapioca blend|wheat starch","","MMC thickeners are modelled as cornflour"),
("breadcrumbs","Breadcrumbs (panko)","pantry",BK,"F001683","exact","dry",N,"panko breadcrumbs","breadcrumbs|seasoned crumb","",""),
("filo","Filo pastry","frozen",FZ,"F006497","exact","as_purchased",N,"filo pastry","","swap_to",""),
("puff_pastry","Puff pastry","frozen",FZ,"F006503","exact","as_purchased",N,"puff pastry sheets","","swap_from","LDL-smart: EVOO-brushed filo"),
("wraps","Wraps, white","pantry",BR,"F001669","exact","as_purchased",N,"wraps white 8 pack","flat bread","",""),
("red_lentils","Red lentils","pantry",LG,"F005184","exact","dry",Y_LEG,"red lentils 500g","split peas","legume",""),
("chickpeas","Chickpeas, canned","pantry",LG,"F002880","exact","as_purchased",N,"chickpeas 400g can","chickpeas","legume","Drained weight"),
("black_beans","Black beans, canned","pantry",LG,"F000448","proxy","as_purchased",N,"black beans 400g can","black beans","legume","AFCD has no black beans; proxy is canned red kidney beans"),
("kidney_beans","Red kidney beans, canned","pantry",LG,"F000448","exact","as_purchased",N,"red kidney beans 400g can","kidney beans","legume",""),
("edamame","Edamame, frozen, shelled","frozen",FZ,"F000459","proxy","as_purchased",N,"edamame frozen","edamame beans","legume","Proxy: AFCD soy bean entry; override with store NIP."),
("peas","Green peas, frozen","frozen",FZ,"F006538","exact","as_purchased",N,"frozen peas 1kg","green peas","legume",""),
("fava_beans","Fava (broad) beans, dried","pantry",LG,"F000416","exact","dry",N,"fava beans","fava beans","legume",""),
("onion","Onion, brown","perishable",FV,"F006225","exact","raw",N,"brown onions 1kg","onion|fried onion|onion powder","",""),
("garlic","Garlic","perishable",FV,"F004193","exact","raw",N,"garlic bulb","garlic","",""),
("ginger","Ginger, fresh","perishable",FV,"F004213","exact","raw",N,"ginger","ginger","",""),
("carrot","Carrot","perishable",FV,"F002276","exact","raw",N,"carrots 1kg","carrot","",""),
("celery","Celery","perishable",FV,"F002390","exact","raw",N,"celery","celery","",""),
("capsicum","Capsicum, red","perishable",FV,"F002247","exact","raw",N,"red capsicum","capsicum|roasted capsicum","",""),
("broccoli","Broccoli","perishable",FV,"F001905","exact","raw",N,"broccoli","broccoli","fibre",""),
("spinach","Baby spinach","perishable",FV,"F008749","exact","raw",N,"baby spinach 120g","spinach|baby spinach","",""),
("kale","Kale","perishable",FV,"F004781","exact","raw",N,"kale","kale","fibre",""),
("pumpkin","Pumpkin, kent","perishable",FV,"F011004","exact","raw",N,"kent pumpkin","pumpkin","",""),
("mushroom","Mushrooms, cup","perishable",FV,"F005946","exact","raw",N,"cup mushrooms","mushroom","",""),
("corn","Corn kernels, frozen","frozen",FZ,"F003202","exact","as_purchased",N,"frozen corn kernels","corn","",""),
("green_beans","Green beans","perishable",FV,"F000431","exact","raw",N,"green beans","green beans","fibre",""),
("cabbage","Cabbage, white","perishable",FV,"F002015","exact","raw",N,"white cabbage","cabbage","",""),
("cauliflower","Cauliflower","perishable",FV,"F002378","exact","raw",N,"cauliflower","cauliflower","",""),
("zucchini","Zucchini","perishable",FV,"F009775","exact","raw",N,"zucchini","zucchini","",""),
("eggplant","Eggplant","perishable",FV,"F003761","exact","raw",N,"eggplant","eggplant","",""),
("leek","Leek","perishable",FV,"F005164","exact","raw",N,"leek","leek","",""),
("spring_onion","Spring onion","perishable",FV,"F006250","exact","raw",N,"spring onions","spring onion|chive flakes","",""),
("chilli","Chilli, fresh red","perishable",FV,"F002901","exact","raw",N,"red chilli","chilli|green chilli|jalapeño|chilli flakes","",""),
("tomato","Tomato","perishable",FV,"F009193","exact","raw",N,"tomatoes","tomato","",""),
("crushed_tomatoes","Crushed tomatoes, canned","pantry",LG,"F009222","exact","as_purchased",N,"crushed tomatoes 400g can","crushed tomatoes|tomato puree","",""),
("tomato_paste","Tomato paste","pantry",LG,"F009208","exact","as_purchased",N,"tomato paste","tomato paste","",""),
("sundried_tomato","Sundried tomatoes","pantry",LG,"F009217","exact","as_purchased",N,"sundried tomatoes","sundried tomatoes|sundried tomato","",""),
("gherkin","Gherkins","pantry",SC,"F004206","exact","as_purchased",N,"gherkins","gherkins","",""),
("bamboo_shoots","Bamboo shoots, canned","pantry",LG,"F000253","exact","as_purchased",N,"bamboo shoots","bamboo shoots","",""),
("avocado","Avocado","perishable",FV,"F000162","exact","raw",N,"avocado","avocado","",""),
("pineapple","Pineapple, canned in juice","pantry",LG,"F006708","exact","as_purchased",N,"pineapple pieces in juice","pineapple","",""),
("lemon_juice","Lemon juice","perishable",FV,"F004726","exact","as_purchased",N,"lemons","lemon juice","",""),
("lime_juice","Lime juice","perishable",FV,"F004729","exact","as_purchased",N,"limes","lime juice","",""),
("coriander","Coriander, fresh","perishable",FV,"F003192","exact","raw",N,"coriander bunch","coriander","",""),
("parsley","Parsley, fresh","perishable",FV,"F006321","exact","raw",N,"parsley bunch","parsley","",""),
("basil","Basil, fresh","perishable",FV,"F000396","exact","raw",N,"basil","basil","",""),
("mint","Mint, fresh","perishable",FV,"F005700","exact","raw",N,"mint","mint","",""),
("soy_sauce","Soy sauce","pantry",SC,"F008065","exact","as_purchased",N,"soy sauce","soy sauce|light soy sauce|soy sauce powder|sweet soy sauce","swap_from","LDL-smart: salt-reduced soy"),
("soy_sauce_rs","Soy sauce, salt reduced","pantry",SC,"F008067","exact","as_purchased",N,"salt reduced soy sauce","","swap_to",""),
("fish_sauce","Fish sauce","pantry",SC,"F008004","exact","as_purchased",N,"fish sauce","fish sauce","",""),
("oyster_sauce","Oyster sauce","pantry",SC,"F008026","exact","as_purchased",N,"oyster sauce","","",""),
("hoisin","Hoisin sauce","pantry",SC,"F008026","proxy","as_purchased",N,"hoisin sauce","hoisin sauce","","Proxy: oyster sauce; override with store NIP."),
("worcestershire","Worcestershire sauce","pantry",SC,"F008094","exact","as_purchased",N,"worcestershire sauce","worcestershire sauce|worcestershire","",""),
("bbq_sauce","Barbecue sauce","pantry",SC,"F007987","exact","as_purchased",N,"bbq sauce","smokey bbq marinade|bbq spice glaze|bbq powder","",""),
("tomato_sauce","Tomato sauce","pantry",SC,"F008085","exact","as_purchased",N,"tomato sauce reduced salt","burger sauce","",""),
("dijon","Dijon mustard","pantry",SC,"F005973","proxy","as_purchased",N,"dijon mustard","dijon mustard|seeded mustard","","Proxy: AFCD cream-style mustard"),
("mayo","Mayonnaise, whole egg","pantry",SC,"F005441","exact","as_purchased",N,"whole egg mayonnaise","mayonnaise|chimichurri mayo|garlic sauce","swap_from","LDL-smart: light mayonnaise or high-protein yoghurt"),
("mayo_light","Mayonnaise, light","pantry",SC,"F005437","exact","as_purchased",N,"light mayonnaise","","swap_to",""),
("pesto","Basil pesto","perishable",SC,"F008029","exact","as_purchased",N,"basil pesto","basil pesto","",""),
("curry_paste","Curry paste (green, red, yellow, massaman)","pantry",SC,"F005702","proxy","as_purchased",N,"green curry paste","green curry paste|yellow curry paste|massaman curry paste|tandoori paste","","AFCD has no curry pastes; proxy is soybean paste. Override with store NIP per paste."),
("gochujang","Gochujang","pantry",SC,"F005702","proxy","as_purchased",N,"gochujang","gochujang paste","","Proxy: soybean paste"),
("chipotle_adobo","Chipotle in adobo","pantry",SC,"F008083","proxy","as_purchased",N,"chipotle in adobo","chipotle pepper|chipotle sauce","","Proxy: tomato sauce"),
("tamarind","Tamarind paste","pantry",SC,"F009081","exact","as_purchased",N,"tamarind puree","tamarind paste","",""),
("satay_sauce","Satay sauce","pantry",SC,"F006579","proxy","as_purchased",N,"satay sauce","satay sauce","","Proxy: peanut butter; override with store NIP"),
("honey","Honey","pantry",SC,"F004380","exact","as_purchased",N,"honey 500g","honey","",""),
("brown_sugar","Brown sugar","pantry",BK,"F008969","exact","as_purchased",N,"brown sugar","brown sugar|palm sugar|caramel sauce|molasses|golden syrup|brown rice syrup","",""),
("sugar","White sugar","pantry",BK,"F008976","exact","as_purchased",N,"white sugar 1kg","sugar|glucose syrup|fructose","",""),
("maple_syrup","Maple syrup","pantry",BK,"F009052","exact","as_purchased",N,"maple syrup","maple syrup","",""),
("vinegar_white","White vinegar","pantry",OV,"F009498","exact","as_purchased",N,"white vinegar","vinegar|white vinegar|rice vinegar|apple cider vinegar|red wine vinegar|sherry vinegar","",""),
("balsamic","Balsamic vinegar","pantry",OV,"F009499","exact","as_purchased",N,"balsamic vinegar","balsamic vinegar","",""),
("red_wine","Red wine (cooking)","pantry",LQ,"F009573","exact","as_purchased",N,"red cooking wine","red wine|cooking wine","","Cooked red wine: alcohol mostly lost"),
("white_wine","White wine (cooking)","pantry",LQ,"F009580","exact","as_purchased",N,"white cooking wine","white wine|rice wine|cooking sake|vodka","",""),
("peanut_butter","Peanut butter, no added sugar or salt","pantry",SC,"F006579","exact","as_purchased",N,"natural peanut butter","peanut butter|peanut butter centre","",""),
("almond_butter","Almond butter","pantry",SC,"F006077","proxy","as_purchased",N,"almond butter","almond butter","","Proxy: almond meal"),
("tahini","Tahini","pantry",SC,"F009076","exact","as_purchased",N,"tahini","","",""),
("stock_chicken","Stock powder, chicken","pantry",SC,"F008933","exact","as_purchased",N,"chicken stock powder","chicken stock powder|natural chicken flavour|mushroom seasoning|flavour stock","","AFCD generic stock powder"),
("stock_beef","Stock powder, beef","pantry",SC,"F008933","exact","as_purchased",N,"beef stock powder","beef stock powder|natural beef flavour|beef jus powder|gravy powder","",""),
("stock_veg","Stock powder, vegetable","pantry",SC,"F008933","exact","as_purchased",N,"vegetable stock powder","vegetable stock powder|vegetable powders|yeast extract|nutritional yeast","",""),
("salt","Salt","pantry",HS,"F007878","exact","as_purchased",N,"iodised salt","salt|sea salt","",""),
("black_pepper","Black pepper, ground","pantry",HS,"F006618","exact","as_purchased",N,"black pepper ground","pepper|black pepper|white pepper|green peppercorns|lemon pepper seasoning|lemon pepper spice","",""),
("paprika","Smoked paprika","pantry",HS,"F006316","exact","as_purchased",N,"smoked paprika","paprika|smoke flavour","swap_to","Used with fennel to replace chorizo and bacon flavour"),
("cumin","Cumin, ground","pantry",HS,"F003327","exact","as_purchased",N,"ground cumin","","",""),
("turmeric","Turmeric, ground","pantry",HS,"F009335","exact","as_purchased",N,"ground turmeric","turmeric","",""),
("curry_powder","Curry powder or garam masala","pantry",HS,"F003337","exact","as_purchased",N,"curry powder","spices|curry powder|tandoori masala|tikka powder|butter chicken spice mix|peri peri spice|fenugreek leaves|imitation saffron","","Generic MMC 'spices' modelled as curry powder"),
("taco_seasoning","Taco or fajita seasoning","pantry",HS,"F009072","exact","as_purchased",N,"taco seasoning","taco seasoning|fajita seasoning|cajun seasoning|seasoning|seasonings","",""),
("oregano","Oregano, dried","pantry",HS,"F006281","exact","as_purchased",N,"dried oregano","oregano|herbs|mixed herbs|herb|sage","",""),
("cinnamon","Cinnamon, ground","pantry",HS,"F002963","exact","as_purchased",N,"ground cinnamon","cinnamon|cinnamon powder","",""),
("fennel_seed","Fennel seeds","pantry",HS,"F003820","proxy","as_purchased",N,"fennel seeds","","swap_to","AFCD has fresh fennel only; seeds used in grams, nutrition negligible"),
("whey","Whey protein concentrate, unflavoured","pantry",HF,"F007493","exact","as_purchased",N,"whey protein unflavoured","whey protein concentrate|protein blend|whey protein isolate|milk protein concentrate|pea protein|wheat protein|wheat protein concentrate|textured soy protein|textured vegetable protein","lean_protein","Override with the NIP of the tub you buy"),
("cocoa","Cocoa powder","pantry",BK,"F002980","exact","as_purchased",N,"cocoa powder","cocoa powder|alkalised cocoa powder","",""),
("dark_choc","Dark chocolate, 70%","pantry",BK,"F002921","exact","as_purchased",N,"dark chocolate 70%","no added sugar dark chocolate|choc|choc chip|chocolate biscuit crumb","",""),
("milk_choc_chips","Milk chocolate chips","pantry",BK,"F002929","exact","as_purchased",N,"milk chocolate chips","milk choc chips|milk chocolate chips|no added sugar milk chocolate|no added sugar protein milk chocolate","",""),
("white_choc_chips","White chocolate chips","pantry",BK,"F002946","exact","as_purchased",N,"white chocolate chips","white chocolate chips|white choc chips|white choc|no added sugar white chocolate|no added sugar protein white chocolate","",""),
("dates","Dates, dried","pantry",NS,"F003496","exact","as_purchased",N,"pitted dates","dates","fibre",""),
("chia","Chia seeds","pantry",NS,"F008209","exact","as_purchased",N,"chia seeds","chia seeds","fibre",""),
("almonds","Almonds","pantry",NS,"F006081","exact","as_purchased",N,"raw almonds","almond","",""),
("cashews","Cashews","pantry",NS,"F006088","exact","as_purchased",N,"raw cashews","cashew","",""),
("peanuts","Peanuts, roasted unsalted","pantry",NS,"F006110","exact","as_purchased",N,"roasted peanuts unsalted","peanut","",""),
("walnuts","Walnuts","pantry",NS,"F006116","exact","as_purchased",N,"walnuts","walnut|pecan|macadamia|hazelnut","",""),
("coconut_desiccated","Desiccated coconut","pantry",BK,"F002987","exact","as_purchased",N,"desiccated coconut","desiccated coconut","",""),
("sesame_seeds","Sesame seeds","pantry",NS,"F008214","exact","as_purchased",N,"sesame seeds","sesame seeds","",""),
("vanilla","Vanilla extract","pantry",BK,"F009350","exact","as_purchased",N,"vanilla extract","natural vanilla flavour|vanilla bean paste","",""),
("baking_powder","Baking powder","pantry",BK,"F000247","exact","as_purchased",N,"baking powder","baking powder|raising agents","",""),
("popcorn_kernels","Popcorn kernels","pantry",BK,"F006844","proxy","as_purchased",N,"popping corn","popcorn","","Proxy: commercial butter popcorn; override with NIP"),
("banana","Banana","perishable",FV,"F000262","exact","raw",N,"bananas","","",""),
("raspberries","Raspberries, frozen","frozen",FZ,"F007618","exact","as_purchased",N,"frozen raspberries","raspberry mix|raspberry powder","",""),
("mango","Mango, frozen","frozen",FZ,"F009887","exact","as_purchased",N,"frozen mango","mango & passionfruit preparation","",""),
("apple","Apple","perishable",FV,"F000110","exact","raw",N,"pink lady apples","dried apple|apple juice","",""),
]

IGNORE = {
    # Industrial additives: no home equivalent, negligible nutrition, absorbed by calibration.
    "water", "humectant", "emulsifier", "preservative", "antioxidant", "antioxidants", "natural flavour",
    "flavours", "stabilisers", "stabiliser", "colour", "colours", "flavour", "sweetener", "sweeteners",
    "vegetable gum", "polydextrose", "soluble tapioca fibre", "isomalto-oligosaccharide", "dietary fibre",
    "creatine monohydrate", "gluten", "preservatives", "food acids", "cake softener", "natural flavours",
    "glycerine", "binder", "glaze", "marinade", "natural colours", "natural colour", "maltodextrin",
    "bamboo fibre", "barley malt extract", "chocolate flavours and colours", "butter flavours and colours",
    "banana flavours and colours", "raspberry flavours and colours", "natural chocolate flavour",
    "natural caramel flavours", "natural caramel flavour", "natural beetroot flavour", "natural raspberry flavour",
    "butter flavour", "sugar free caramel chips", "coffee powder", "soybean solids", "\"",
}
# Composite MMC components: expanded into their parts by the recipe (Phase 2), not bought as one item.
COMPOSITE = {
    "vegetables", "protein blend", "cake mix", "soy crisp", "marshmallow", "cookie pieces", "caramel fudge",
    "caramel fudge pieces", "choc hazelnut centre", "caramel centre", "strawberry centre", "vanilla biscuit crumb",
    "hot & spicy crumbed chicken", "crumbed chicken", "miso sesame dressing", "nam jim sauce",
    "lemongrass", "tabasco", "butter chicken sauce", "green curry sauce", "massaman sauce", "mushroom sauce",
    "peri peri sauce",
}

FIELDS = ["id", "name", "kind", "aisle", "afcd_id", "match", "state", "cooked_yield", "yield_source",
          "search", "mmc_aliases", "ldl_role", "note"]


def main(out=Path(__file__).resolve().parents[2] / "data" / "reviewed" / "ingredients.csv"):
    with open(out, "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(FIELDS)
        for (i, n, k, a, af, m, st, (y, ys), s, al, role, note) in R:
            w.writerow([i, n, k, a, af, m, st, "" if y is None else y, ys, s, al, role, note])
    with open(out.parent / "mmc_ignore.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["mmc_name", "treatment", "reason"])
        for n in sorted(IGNORE):
            w.writerow([n, "ignore", "industrial additive with no home equivalent; nutrition absorbed by calibration"])
        for n in sorted(COMPOSITE):
            w.writerow([n, "composite", "expanded into parts in the recipe (Phase 2)"])
    print(len(R), "ingredients written")


if __name__ == "__main__":
    main()

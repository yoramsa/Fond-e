/**
 * Modèle de statuts de SASU fourni par l'équipe. Provisoire : aucun professionnel ne l'a encore validé.
 * Légalgo remplit les cases et n'ajoute aucune clause. Pour changer de modèle, modifier ce texte et
 * augmenter la version ; les cases sont calculées dans `preparer.ts`. Le projet rédigé est relu par le
 * moteur comme n'importe quel document : `npm test` vérifie qu'il y retrouve les bonnes valeurs.
 *
 * `{{case}}` valeur du dossier ; `[option]` ligne gardée seulement dans ce cas ; `# ` article ;
 * `## ` sous-titre ; `! ` titre centré ; `= ` ligne centrée ; `~ ` avertissement ; `- ` élément de liste.
 */
export const VERSION_MODELE = 2;

export const MODELE = `[provisoire] ! PROJET DE STATUTS
[provisoire] ~ Document provisoire, préparé par Légalgo à partir du dossier. Le modèle doit encore être validé par un professionnel.
! {{denomination}}
= SOCIÉTÉ PAR ACTIONS SIMPLIFIÉE UNIPERSONNELLE
= Au capital de {{capital}}
= Siège social : {{siege_adresse}}
! STATUTS CONSTITUTIFS

{{soussigne}} :
{{associe_nom_complet}}, {{associe_naissance}}, demeurant {{associe_adresse}}, de nationalité {{associe_nationalite}}
a établi, ainsi qu'il suit, les statuts de la société par actions simplifiée unipersonnelle que l'associé unique a décidé d'instituer.

# ARTICLE 1 - FORME
Il est formé par l'associé unique sus-dénommé une société par actions simplifiée unipersonnelle régie par :
- les dispositions des articles L. 227-1 à L. 227-20 et L. 244-1 à L. 244-4 du Code de commerce ;
- dans la mesure où elles sont compatibles avec les dispositions particulières aux sociétés par actions simplifiées, les dispositions relatives aux sociétés anonymes, à l'exception des articles L. 225-17 à L. 225-126 du Code de commerce et les dispositions générales relatives à toute société des articles 1832 à 1844-17 du Code civil ;
- les dispositions des présents statuts.
Elle fonctionne sous la même forme avec un ou plusieurs associés.

# ARTICLE 2 - OBJET
La présente société par actions simplifiée unipersonnelle a pour objet, en France et à l'étranger :
{{activite}}
Et plus généralement toutes opérations de quelque nature qu'elles soient, économiques ou juridiques, financières, civiles ou commerciales, pouvant se rattacher, directement ou indirectement, à cet objet ou à tous objets similaires, connexes ou complémentaires.
La participation, directe ou indirecte, de la société à toutes activités ou opérations industrielles, commerciales ou financières, mobilières ou immobilières, en France ou à l'étranger, sous quelque forme que ce soit, dès lors que ces activités ou opérations peuvent se rattacher, directement ou indirectement, à l'objet social ou à tous objets similaires, connexes ou complémentaires.
En vertu des dispositions de l'article L. 227-2 du Code de commerce, la société ne pourra faire publiquement appel à l'épargne.

# ARTICLE 3 - DÉNOMINATION
La présente société par actions simplifiée a pour dénomination sociale :
= {{denomination}}
[sigle] Son sigle est : {{sigle}}.
Dans tous les actes et documents émanant de la société et destinés aux tiers, la dénomination sera précédée ou suivie immédiatement des mots écrits lisiblement "Société par actions simplifiée" ou des initiales "S.A.S.U.", de l'énonciation du montant du capital social, ainsi que du numéro d'identification SIREN et de la mention RCS suivie du nom de la ville où se trouve le greffe où elle sera immatriculée.

# ARTICLE 4 - SIÈGE SOCIAL
Le siège social est fixé : {{siege_adresse}},
situé dans le ressort du Tribunal de commerce {{du_tribunal}}, lieu de son immatriculation au Registre du commerce et des sociétés.
Le transfert du siège social, la création, le déplacement, la fermeture des succursales, agences et dépôts situés en tous lieux ou à l'étranger interviennent sur simple décision du président.

# ARTICLE 5 - DURÉE
La durée de la société est fixée à 99 années à compter de la date de son immatriculation au Registre du commerce et des sociétés, sauf dissolution anticipée ou prorogation.
Cette durée peut, par décision de l'associé unique ou de la collectivité des associés délibérant dans les conditions prévues pour les décisions extraordinaires, être prorogée une ou plusieurs fois sans que chaque prorogation puisse excéder 99 ans. Un an au moins avant la date d'expiration de la société, le président doit provoquer une délibération de la collectivité des associés à l'effet de décider si la société doit être prorogée. A défaut, tout associé peut demander au Président du Tribunal de commerce du lieu du siège social statuant sur requête, la désignation d'un mandataire de justice chargé de provoquer la délibération et la décision ci-dessus prévues.

# ARTICLE 6 - APPORTS
Lors de la constitution, l'associé unique fait apport d'une somme d'un montant total de {{capital_en_lettres}} ({{capital}}), correspondant au montant du capital social et à {{nombre_actions}} actions de {{valeur_action_en_lettres}} ({{valeur_action}}) de nominal chacune, souscrites en totalité et libérées à hauteur de {{montant_verse}}.
La somme de {{montant_verse}} sera déposée, avant la signature des présents statuts, à un compte ouvert au nom de la société en formation.

# ARTICLE 7 - CAPITAL SOCIAL
Le capital social de la société par actions simplifiée est fixé à la somme de {{capital_en_lettres}} ({{capital}}).
Il est divisé en {{nombre_actions}} actions de {{valeur_action}} chacune, de même catégorie, libérées comme il a été dit ci-dessus, numérotées de 1 à {{nombre_actions}} et attribuées en totalité à l'associé unique.

# ARTICLE 8 - MODIFICATIONS DU CAPITAL SOCIAL
1 - Le capital social peut être augmenté par tous procédés et selon toutes modalités prévues par la loi et les règlements en vigueur, en vertu d'une décision de l'associé unique.
En cas de pluralité d'associés, l'Assemblée Générale Extraordinaire, sur le rapport du président, sera seule compétente pour décider d'une augmentation de capital.
Les associés ont, proportionnellement au nombre de leurs actions, un droit de préférence à la souscription des actions de numéraire émises pour réaliser une augmentation de capital.
La collectivité des associés qui décide l'augmentation de capital peut supprimer ce droit préférentiel de souscription, totalement ou partiellement, en faveur d'un ou plusieurs associés dénommés, dans le respect des conditions prévues par la loi.
En outre, chaque associé peut, sous certaines conditions, renoncer individuellement à ce droit préférentiel de souscription.
Le droit à l'attribution d'actions nouvelles, à la suite de l'incorporation au capital de réserves, bénéfices ou primes d'émission appartient au nu-propriétaire, sous réserve des droits de l'usufruitier.
2 - Le capital social peut être réduit par tous procédés et selon toutes modalités prévues par la loi et les règlements en vigueur, en vertu d'une décision de l'associé unique.
En cas de pluralité d'associés, l'Assemblée Générale Extraordinaire, sur le rapport du président, sera seule compétente pour décider une réduction de capital.
Elle pourra avoir lieu notamment pour cause de pertes ou par voie de remboursement ou de rachat partiels des actions, de réduction de leur nombre ou de leur valeur nominale, le tout dans les limites et sous les réserves fixées par la loi et, en aucun cas, la réduction de capital ne peut porter atteinte à l'égalité des associés. La réduction du capital à un montant inférieur au minimum légal ne peut être décidée que sous la condition suspensive d'une augmentation de capital destinée à amener celui-ci au moins au minimum légal, à moins que la société ne se transforme en société d'une autre forme n'exigeant pas un capital supérieur au capital social après sa réduction.
À défaut, tout intéressé peut demander en justice la dissolution de la société. Celle-ci ne peut être prononcée si au jour où le tribunal statue sur le fond, la régularisation a eu lieu.

# ARTICLE 9 - LIBÉRATION DES ACTIONS
Lors de la constitution de la société, les actions de numéraire sont libérées, lors de la souscription, de la moitié au moins de leur valeur nominale.
Lors d'une augmentation de capital, les actions de numéraire sont libérées, lors de la souscription, d'un quart au moins de leur valeur nominale et, le cas échéant, de la totalité de la prime d'émission.
La libération du surplus doit intervenir en une ou plusieurs fois sur appel du président, dans le délai de cinq ans à compter de l'immatriculation au Registre du commerce et des sociétés en ce qui concerne le capital initial, et dans le délai de cinq ans à compter du jour où l'opération est devenue définitive en cas d'augmentation de capital.
Les appels de fonds sont portés à la connaissance du ou des souscripteurs quinze jours au moins avant la date fixée pour chaque versement, par lettre recommandée avec accusé de réception, adressée à chaque actionnaire.
Tout retard dans le versement des sommes dues sur le montant non libéré des actions entraîne de plein droit intérêt au taux légal à partir de la date d'exigibilité, sans préjudice de l'action personnelle que la société peut exercer contre l'actionnaire défaillant et des mesures d'exécution forcée prévues par la loi.

# ARTICLE 10 - FORME DES ACTIONS
Les actions émises par la société ont obligatoirement la forme nominative.
Elles donnent lieu à une inscription en comptes "nominatifs purs" ou "nominatifs administrés" selon les modalités prévues par le "cahier des charges des émetteurs - teneurs de comptes de valeurs mobilières non admises en SICOVAM" approuvé par la Direction du Trésor, par la société au nom de chaque associé dans les conditions et selon les modalités prévues par la loi et les règlements en vigueur sur les sociétés commerciales pour les sociétés anonymes.
À la demande d'un associé, une attestation d'inscription en compte lui sera délivrée par la société.

# ARTICLE 11 - DROITS ET OBLIGATIONS ATTACHÉS AUX ACTIONS
Toute action donne droit à une part nette proportionnelle à la quotité de capital qu'elle représente dans les bénéfices et réserves ou dans l'actif social lors de toute distribution, amortissement ou répartition, au cours de la vie de la société, comme en cas de liquidation, ceci dans les conditions et modalités par ailleurs stipulées dans les présents statuts.
Le cas échéant, et pour parvenir à ce résultat, il est fait masse de toutes exonérations fiscales comme de toutes taxations pouvant être prises en charge par la société auxquelles ces distributions, amortissements ou répartitions pourraient donner lieu.
Tout associé dispose notamment des droits suivants à exercer dans les conditions et sous les éventuelles restrictions légales et réglementaires : droit préférentiel de souscription aux augmentations de capital ou aux émissions d'obligations convertibles en actions, droit à l'information permanente ou préalable aux consultations collectives ou assemblées générales, droit de poser des questions écrites avant toute consultation collective ou, deux fois par an, sur tout fait de nature à compromettre la continuité de l'exploitation, droit de récuser les commissaires aux comptes.
Chaque action donne en outre le droit au vote et à la représentation dans les consultations collectives ou assemblées générales.
Les associés ne sont responsables du passif social qu'à concurrence de leurs apports.
Les droits et obligations suivent l'action quelle qu'en soit le titulaire.
La propriété d'une action comporte de plein droit adhésion aux statuts de la société et aux décisions de l'Assemblée Générale.

# ARTICLE 12 - INDIVISIBILITÉ DES ACTIONS
Les actions sont indivisibles à l'égard de la société.
En cas de pluralité d'associés, les propriétaires indivis d'actions sont tenus de se faire représenter auprès de la société par un seul d'entre eux, considéré comme seul propriétaire ou par un mandataire unique ; en cas de désaccord, le mandataire unique peut être désigné à la demande de l'indivisaire le plus diligent.
La désignation du représentant de l'indivision doit être notifiée à la société dans le mois de la survenance de l'indivision. Toute modification dans la personne du représentant de l'indivision n'aura d'effet, vis-à-vis de la société, qu'à l'expiration d'un délai d'un mois à compter de sa notification à la société, justifiant de la régularité de la modification intervenue.
Le droit de vote est exercé par le propriétaire des titres remis en gage.

# ARTICLE 13 - NUE PROPRIÉTÉ - USUFRUIT
Le droit de vote appartient à l'usufruitier dans les assemblées générales ordinaires et au nu-propriétaire dans les assemblées générales extraordinaires.
Cependant, les associés concernés peuvent convenir de toute autre répartition du droit de vote aux consultations collectives. La convention est notifiée par lettre recommandée à la société, qui sera tenue d'appliquer cette convention pour toute consultation collective qui aurait lieu après l'expiration d'un délai d'un mois suivant l'envoi de cette lettre.
Toutefois, dans tous les cas, le nu-propriétaire aura le droit de participer aux assemblées générales.

# ARTICLE 14 - COMPTES COURANTS
Outre les apports, l'associé unique ou les associés dont les actions sont intégralement libérées pourront verser ou laisser à disposition de la société toutes sommes dont elle pourrait avoir besoin. Ces sommes sont inscrites au crédit d'un compte ouvert au nom de l'associé concerné.
Les comptes courants ne doivent jamais être débiteurs.
La société a la faculté d'en rembourser tout ou partie, après avis donné par écrit un mois à l'avance, sauf stipulation contraire.
Les sommes mises ainsi à la disposition de la société sont rémunérées jour par jour au taux légal.

# ARTICLE 15 - TRANSMISSION DES ACTIONS
Les cessions ou transmissions, sous quelque forme que ce soit, des actions détenues par l'associé unique sont libres.
En cas de dissolution de l'éventuelle communauté de biens existant entre l'associé unique, personne physique, et son conjoint, la société continue de plein droit, soit avec un associé unique si la totalité des actions est attribuée à l'un des époux, soit avec les deux associés si les actions sont partagées entre les époux.
En cas de décès de l'associé unique, la société continue de plein droit entre ses ayants droit ou héritiers, et éventuellement son conjoint survivant.
En cas de pluralité d'associés, les cessions d'actions seront soumises aux dispositions relatées ci-après.
Les actions sont librement transmissibles, sauf dispositions législatives ou réglementaires contraires.

# ARTICLE 16 - MODIFICATION DU CONTRÔLE D'UNE SOCIÉTÉ ASSOCIÉE
En cas de pluralité d'associés, toute société associée doit notifier à la société la liste de ses propres associés et la répartition entre eux de son capital social. Lorsqu'un ou plusieurs de ces associés sont eux-mêmes des personnes morales, la notification doit contenir la répartition du capital de ces personnes morales et l'indication de la ou des personnes ayant le contrôle ultime de la société associée.
Tout changement relatif à ces informations doit être notifié à la société dans un délai de quinze jours de sa prise d'effet à l'égard des tiers. Toutes ces notifications interviennent, soit par acte extrajudiciaire soit par lettre recommandée avec accusé de réception.
En cas de modification du contrôle d'une société associée au sens de l'article L. 233-3 du Code de commerce, l'exercice de ses droits non pécuniaires est de plein droit suspendu à date de la modification.
Dans le mois suivant la notification de la modification, le président consulte la collectivité des associés délibérant dans les conditions prévues pour les décisions ordinaires sur les conséquences à tirer de cette modification.
À la majorité des deux tiers des autres associés, la collectivité des associés agrée la modification ou impartit à la société associée intéressée un délai d'un mois pour régulariser sa situation.
À défaut de régularisation dans le délai imparti, la société intéressée sera exclue de la société dans les conditions ci-après prévues.
Si, au terme de la procédure d'exclusion, celle-ci n'est pas prononcée, la suspension des droits non pécuniaires cesse immédiatement.
La présente clause ne peut être annulée ou modifiée qu'à l'unanimité des associés.

# ARTICLE 17 - DIRECTION DE LA SOCIÉTÉ
## Président
La société est représentée à l'égard des tiers par un président qui est soit une personne physique salariée ou non, associée ou non de la société, soit une personne morale associée ou non de la société.
La personne morale président est représentée par son représentant légal sauf si, lors de sa nomination ou à tout moment en cours de mandat, elle désigne une personne spécialement habilitée à la représenter en qualité de représentant.
Lorsqu'une personne morale est nommée président, ses dirigeants sont soumis aux mêmes conditions et obligations et encourent les mêmes responsabilités civile et pénale que s'ils étaient président en leur propre nom, sans préjudice de la responsabilité solidaire de la personne morale qu'ils dirigent.
Les règles fixant la responsabilité des membres du conseil d'administration des sociétés anonymes sont applicables au président de la société par actions simplifiée.
## 1 - Nomination du président.
Le président est nommé par l'associé unique ou, en cas de pluralité d'associés, une décision collective des associés délibérant dans les conditions prévues pour les décisions ordinaires et prise à la majorité.
## 2 - Durée du mandat.
La durée du mandat du président est fixée à {{duree_mandat}}, renouvelable par tacite reconduction et prenant fin à l'issue de la consultation annuelle de l'associé unique ou de la collectivité des associés appelée à statuer sur les comptes annuels de l'exercice écoulé et tenue dans l'année au cours de laquelle expire son mandat.
Le mandat du président est renouvelable sans limitation.
## 3 - Démission - Révocation.
Les fonctions de président prennent fin soit par le décès, la démission, la révocation, l'expiration de son mandat, soit par l'ouverture à son encontre d'une procédure de redressement ou de liquidation judiciaires.
Le président peut démissionner de son mandat sous réserve de respecter un préavis de 3 mois lequel pourra être réduit par l'associé unique ou, en cas de pluralité d'associés, par la collectivité des associés qui aura à statuer sur le remplacement du président démissionnaire.
La démission du président n'est recevable que si elle est adressée à l'associé unique ou à chacun des associés par lettre recommandée.
Le président personne morale associée sera démissionnaire d'office au jour de l'ouverture d'une procédure de redressement ou de liquidation judiciaires.
Le président est révocable à tout moment par décision de l'associé unique ou de la collectivité des associés délibérant dans les conditions prévues pour les décisions ordinaires et prise à la majorité.
La décision de révocation du président peut ne pas être motivée.
En outre, le président est révocable par le Tribunal de commerce pour cause légitime, à la demande de tout associé.
La révocation du président personne morale ou du président personne physique, dont le mandat social n'est pas rémunéré, ne peut en aucun cas ouvrir droit à versement par la société d'indemnité de cessation de fonctions.
## 4 - Rémunération.
Le président peut recevoir une rémunération en compensation de la responsabilité et de la charge attachées à ses fonctions dont les modalités de fixation et de règlement sont déterminées par l'associé unique ou, en cas de pluralité d'associés, par une décision collective des associés délibérant dans les conditions prévues pour les décisions ordinaires.
Cette rémunération peut consister en un traitement fixe ou proportionnel ou à la fois fixe et proportionnel au bénéfice ou au chiffre d'affaires.
En outre, le président est remboursé de ses frais de représentation et de déplacement sur justification.
Cette rémunération et ces frais sont comptabilisés en frais généraux de la société.
Le président, personne physique, ou le représentant de la personne morale président, peut être également lié à la société par un contrat de travail à condition que ce contrat corresponde à un emploi effectif.
## 5 - Pouvoirs du président.
Dans les rapports avec les tiers, le président représente la société et est investi des pouvoirs les plus étendus pour agir en toute circonstance au nom de la société dans les limites de son objet social.
Les dispositions des présents statuts limitant les pouvoirs du président sont inopposables aux tiers.
La société est engagée même par les actes du président qui ne relèvent pas de l'objet social, à moins qu'elle ne prouve que le tiers savait que l'acte dépassait cet objet ou qu'il ne pouvait l'ignorer compte tenu des circonstances, la seule publication des statuts ne suffisant pas à constituer cette preuve.
Dans les rapports entre associés, le président peut accomplir tous actes de direction, de gestion et d'administration de la société, dans la limite de l'objet social.
Par application des dispositions de l'article L. 227-9 du Code de commerce et comme il sera ci-après relaté, toutes décisions en matière d'augmentation, d'amortissement ou de réduction du capital de la société, de fusion, de scission, de dissolution, de nomination de commissaires aux comptes, de comptes annuels et de bénéfices relèvent de la compétence exclusive de l'associé unique ou de la collectivité des associés.
Dans les rapports entre la société et son comité d'entreprise, le président constitue l'organe social auprès duquel les délégués dudit comité exercent les droits définis par l'article 432-6 du Code du travail.
Le président peut déléguer à toute personne de son choix certains de ses pouvoirs pour l'exercice de fonctions spécifiques ou l'accomplissement de certains actes.

# ARTICLE 18 - CONSEIL DE LA PRÉSIDENCE - CONSEIL DE SURVEILLANCE
Un Conseil de la Présidence ou un Conseil de surveillance pourra être créé par l'associé unique ou la collectivité des associés.
Ledit conseil aura pour mission de contrôler le Président dans l'exercice de ses fonctions.
Le fonctionnement et les pouvoirs de ce conseil seront définis par la décision qui le nommera.

# ARTICLE 19 - CONVENTIONS ENTRE LA SOCIÉTÉ ET SES DIRIGEANTS
En vertu de l'article L. 227-10 du Code de commerce, le ou les commissaires aux comptes présentent aux associés un rapport sur les conventions intervenues directement ou par personne interposée entre la société et son représentant ou ses dirigeants.
Les associés statuent sur ce rapport.
Les conventions non approuvées produisent néanmoins leurs effets à charge pour la personne intéressée et éventuellement pour le président et les autres dirigeants d'en supporter les conséquences dommageables pour la société.
Lorsque la société ne comprend qu'un seul associé, il est seulement fait mention au registre des conventions intervenues directement ou par personnes interposées entre la société et son dirigeant.

# ARTICLE 20 - DÉCISIONS COLLECTIVES
## 1 - Nature - Majorité.
L'associé unique exerce les pouvoirs dévolus à l'assemblée des associés. Il ne peut déléguer ses pouvoirs.
Ses décisions sont constatées par des procès-verbaux signés par lui et répertoriés dans un registre coté et paraphé comme les registres d'assemblées.
En cas de pluralité d'associés, les décisions collectives sont prises, au choix de la présidence, soit en assemblée générale, soit par consultation par correspondance, soit par téléconférence téléphonique ou audiovisuelle.
Elles peuvent aussi s'exprimer dans un acte authentique ou sous seings privés.
Tous moyens de télécommunication peuvent être utilisés dans l'expression des décisions.
Toutefois, les décisions collectives suivantes ne pourront être prises qu'en assemblée générale :
- approbation annuelle des comptes et affectation des bénéfices ;
- nomination des commissaires aux comptes ;
- augmentation, amortissement ou réduction du capital social ;
- fusion, scission, apports partiels d'actif soumis au régime des scissions ;
- dissolution.
Les consultations de la collectivité des associés, sont provoquées par le président, un ou plusieurs associés détenant ensemble plus de 10% des actions composant le capital social, tout commissaire aux comptes ou par un mandataire désigné en justice.
Lorsque l'initiateur de la consultation n'est pas le président, la décision collective est alors impérativement prise en assemblée générale, à l'exclusion de toute autre forme de consultation.
Chaque associé a le droit de participer aux décisions collectives et dispose d'un nombre de voix égal à celui des actions qu'il possède.
Les décisions collectives des associés sont dites ordinaires ou extraordinaires.
a) Sont de nature ordinaire, toutes les décisions qui ne modifient pas les statuts. Relèvent ainsi exclusivement d'une décision ordinaire des associés, sans que la liste ci-après soit limitative :
- l'approbation annuelle des comptes et l'affectation des bénéfices ;
- le quitus donné aux dirigeants de la société;
- la nomination des commissaires aux comptes.
L'assemblée générale ordinaire ne délibère valablement, sur première consultation, que si les associés présents ou représentés possèdent au moins la majorité des actions ayant le droit de vote.
Sur deuxième consultation aucun quorum n'est requis.
Elle statue à la majorité des voix dont disposent les actionnaires présents et représentés.
b) Sont de nature extraordinaire, toutes les décisions emportant modification directe ou indirecte des statuts ainsi que celles dont les présents statuts exigent expressément qu'elles revêtent une telle nature.
Relèvent ainsi exclusivement d'une décision extraordinaire des associés, sans que la liste ci-après soit limitative :
- l'augmentation, l'amortissement ou la réduction du capital social ;
- toute opération de fusion, scission, apports partiels d'actif soumis au régime des scissions ;
- la dissolution de la société.
L'assemblée générale extraordinaire ne délibère valablement, sur première consultation, que si les associés présents ou représentés possèdent au moins les deux tiers des actions ayant le droit de vote.
Sur deuxième consultation aucun quorum n'est requis.
Elle statue à la majorité des deux tiers des voix dont disposent les actionnaires présents et représentés.
c) Par dérogation aux dispositions qui précèdent, l'adoption ou la modification des éventuelles clauses statutaires relatives à l'inaliénabilité temporaire des actions, aux droits de préemption des associés en cas de cession d'actions, à la procédure d'agrément des cessions d'actions, au changement de contrôle d'une personne morale associée ou à la procédure d'expulsion des associés requièrent une décision unanime des associés.
De même toute décision, y compris de transformation, ayant pour effet d'augmenter les engagements d'un ou plusieurs associés ne peut être prise qu'à l'unanimité d'entre eux.
Les décisions collectives des associés, quel qu'en soit leur mode, sont constatées par des procès-verbaux établis sur un registre spécial, ou sur des feuillets mobiles numérotés.
Ce registre ou ces feuillets mobiles sont tenus au siège de la société. Ils sont signés le jour même de la consultation par le président de séance.
Les procès-verbaux devront indiquer le mode, le lieu et la date de la consultation, l'identité des associés ou mandataires ayant pris part à la consultation, le nombre d'actions détenues par chacun, les documents et rapports soumis à discussion, un exposé des débats ainsi que le texte des résolutions et sous chaque résolution le résultat du vote.
Les copies ou extraits des procès-verbaux des décisions collectives sont valablement certifiés par le président, ou un fondé de pouvoir habilité à cet effet.
## 2 - Modalités.
a) Assemblées.
La convocation est faite par tous procédés de communication écrite 15 jours avant la date de la réunion et mentionne le jour, l'heure, le lieu et l'ordre du jour de la réunion.
L'ordre du jour est arrêté par l'auteur de la convocation.
Dès la convocation, le texte du projet des résolutions proposées et tous documents nécessaires à l'information des associés sont tenus à leur disposition au siège social où ils peuvent en prendre connaissance ou copie.
Les associés peuvent demander que ces documents leur soient adressés par simple lettre, soit à leurs frais par lettre recommandée.
Lorsque l'ordre du jour porte sur la reddition des comptes, doivent être joints à la convocation le rapport de la présidence contenant un exposé sommaire de la situation de la société au cours de l'exercice écoulé ainsi que le rapport du ou des commissaires aux comptes.
Les réunions des assemblées générales ont lieu au siège social ou en tout autre endroit indiqué dans la convocation.
L'assemblée est présidée par le président ; à défaut, l'assemblée élit son président de séance.
À chaque assemblée est tenue une feuille de présence.
Les associés peuvent se faire représenter aux délibérations de l'assemblée par un autre associé.
Chaque mandataire peut disposer d'un nombre illimité de mandats.
Les mandats peuvent être donnés par tous procédés de communication écrite.
En cas de contestation sur la validité du mandat conféré, la charge de la preuve incombe à celui qui se prévaut de l'irrégularité du mandat.
b) Consultations écrites.
En cas de consultation écrite, le président doit adresser à chacun des associés par courrier recommandé avec accusé de réception, un bulletin de vote, en deux exemplaires, portant les mentions suivantes :
- Sa date d'envoi aux associés ;
- La date à laquelle la société devra avoir reçu les bulletins de vote. A défaut d'indication de cette date, le délai maximal de réception des bulletins sera de dix jours à compter de la date d'expédition du bulletin de vote ;
- La liste des documents joints et nécessaires à la prise de décision ;
- Le texte des résolutions proposées avec, sous chaque résolution, l'indication des options de délibérations (adoption ou rejet) ;
- L'adresse à laquelle doivent être retournés les bulletins.
Chaque associé devra compléter le bulletin de vote en cochant, pour chaque résolution, une case unique correspondant au sens de son vote. Si aucune ou plus d'une case ont été cochées pour une même résolution, le vote sera réputé être un vote de rejet.
Chaque associé doit retourner un exemplaire de ce bulletin de vote dûment complété, daté et signé, à l'adresse indiquée, et, à défaut, au siège social.
Le défaut de réponse d'un associé dans le délai indiqué vaut abstention totale de l'associé concerné.
Dans les cinq jours ouvrés suivant la réception du dernier bulletin de vote et au plus tard le cinquième jour ouvré suivant la date limite fixée pour la réception des bulletins, le président établit, date et signe le procès-verbal des délibérations.
Les bulletins de vote, les preuves d'envoi de ces bulletins et le procès-verbal des délibérations sont conservés au siège social.
c) Téléconférences.
En cas de consultation de la collectivité des associés par voie de téléconférence, le président, dans la journée de la consultation, établit, date et signe un exemplaire du procès-verbal des délibérations de la séance portant :
- L'identification des associés ayant voté ;
- Celle des associés n'ayant pas participé aux délibérations ;
- Ainsi que, pour chaque résolution, l'identification des associés avec le sens de leurs votes respectifs (adoption ou rejet).
Le président en adresse immédiatement un exemplaire par télécopie ou tout autre procédé de communication écrite à chacun des associés. Les associés votent en retournant une copie au président, le jour même, après signature, par télécopie ou tout autre procédé de communication écrite.
En cas de délégations de pouvoirs, une preuve des mandats est également communiquée au président par le même moyen.
Les preuves d'envoi du procès-verbal aux associés et les copies en retour signées des représentants des associés sont conservées au siège social.

# ARTICLE 21 - DROIT D'INFORMATION PERMANENT
Tout associé a le droit, à toute époque, de prendre connaissance ou copie au siège social des statuts à jour de la société ainsi que des documents ci-après concernant les trois derniers exercices sociaux :
- En cas de pluralité d'associés, la liste des associés avec le nombre d'actions dont chacun d'eux est titulaire et, le cas échéant, le nombre de droits de vote attachés à ces actions ;
- Les comptes annuels comprenant le bilan, le compte de résultat et l'annexe ;
- Les inventaires ;
- Les rapports et documents soumis aux associés à l'occasion des décisions collectives ;
- Les procès-verbaux des décisions collectives comportant en annexe, le cas échéant, les pouvoirs des associés représentés.

# ARTICLE 22 - EXERCICE SOCIAL
Chaque exercice social a une durée d'une année, qui commence le {{exercice_debut}} et finit le {{exercice_fin}}.
Par exception, le premier exercice commence le jour de l'immatriculation de la société au Registre du commerce et des sociétés et se termine le {{premier_exercice_cloture}}.

# ARTICLE 23 - INVENTAIRE - COMPTES ANNUELS
Il est tenu une comptabilité régulière des opérations sociales, conformément à la loi.
À la clôture de chaque exercice, le président dresse l'inventaire des divers éléments de l'actif et du passif existant à cette date.
Il dresse également le bilan décrivant les éléments actifs et passifs et faisant apparaître de façon distincte les capitaux propres, le compte de résultat récapitulant les produits et les charges de l'exercice, ainsi que l'annexe complétant et commentant l'information donnée par le bilan et le compte de résultat.
Il est procédé, même en cas d'absence ou d'insuffisance du bénéfice, aux amortissements et provisions nécessaires. Le montant des engagements cautionnés, avalisés ou garantis est mentionné à la suite du bilan.
Le président établit le rapport de gestion sur la situation de la société durant l'exercice écoulé, son évolution prévisible, les événements importants survenus entre la date de clôture de l'exercice et la date à laquelle il est établi, ses activités en matière de recherche et de développement.
Tous ces documents sont mis à la disposition du commissaire aux comptes de la société dans les conditions légales.
En vertu des dispositions de l'article L. 227-9 du Code de commerce, l'associé unique doit approuver les comptes, après rapport du commissaire aux comptes, dans le délai de six mois à compter de la clôture de l'exercice.
En cas de pluralité d'associés, la collectivité des associés, délibérant dans les conditions fixées pour les décisions ordinaires, doit statuer sur les comptes de l'exercice écoulé dans les six mois de la clôture de l'exercice ou, en cas de prolongation, dans le délai fixé par décision de justice.

# ARTICLE 24 - AFFECTATION ET RÉPARTITION DU RÉSULTAT
Le compte de résultat qui récapitule les produits et charges de l'exercice fait apparaître par différence, après déduction des amortissements et des provisions, le bénéfice ou la perte de l'exercice clos.
Sur le bénéfice de l'exercice diminué, le cas échéant, des pertes antérieures, il est prélevé cinq pour cent au moins pour constituer le fonds de réserve légale. Ce prélèvement cesse d'être obligatoire lorsque le fonds de réserve atteint le dixième du capital social ; il reprend son cours lorsque, pour une cause quelconque, la réserve légale est descendue au-dessous de ce dixième.
Le bénéfice distribuable est constitué par le bénéfice de l'exercice diminué des pertes antérieures et des sommes à porter en réserve, en application de la loi et des statuts, et augmenté du report bénéficiaire.
Sur ce bénéfice, l'associé unique ou la collectivité des associés peut prélever toutes sommes qu'il ou qu'elle juge à propos d'affecter à la dotation de tous fonds de réserves facultatives, ordinaires ou extraordinaires, ou de reporter à nouveau.
Le solde, s'il en existe, est réparti, en cas de pluralité d'associés, par décision de la collectivité des associés proportionnellement au nombre d'actions appartenant à chacun d'eux.
En outre, la collectivité des associés peut décider la mise en distribution de sommes prélevées sur les réserves dont la société a la disposition, en indiquant expressément les postes de réserves sur lesquels les prélèvements sont effectués. Toutefois, les dividendes sont prélevés par priorité sur les bénéfices de l'exercice.
En outre, en cas de pluralité d'associés, la collectivité des associés peut décider que, sur ledit solde, une majoration de dividende dans la limite de dix pour cent peut être attribuée à tout associé qui justifie, à la clôture de l'exercice, d'une inscription nominative depuis deux ans au moins et du maintien de celle-ci à la date de mise en paiement du dividende. Son taux est fixé par la collectivité des associés. La même majoration peut être attribuée, dans les mêmes conditions, en cas de distribution d'actions gratuites.
Hors le cas de réduction du capital, aucune distribution ne peut être faite à l'associé unique ou aux associés lorsque les capitaux propres sont ou deviendraient à la suite de celle-ci, inférieurs au montant du capital augmenté des réserves que la loi ou les statuts ne permettent pas de distribuer. L'écart de réévaluation n'est pas distribuable. Il peut être incorporé en tout ou partie au capital.
Les pertes, s'il en existe, sont après l'approbation des comptes par l'associé unique ou la collectivité des associés, reportées à nouveau, pour être imputées sur les bénéfices des exercices ultérieurs jusqu'à extinction.

# ARTICLE 25 - PAIEMENT DES DIVIDENDES - ACOMPTES
Lorsqu'un bilan établi au cours ou à la fin de l'exercice et certifié par un commissaire aux comptes fait apparaître que la société, depuis la clôture de l'exercice précédent, après constitution des amortissements et provisions nécessaires et déduction faite s'il y a lieu des pertes antérieures ainsi que des sommes à porter en réserve, en application de la loi ou des statuts, a réalisé un bénéfice, il peut être distribué sur décision du président des acomptes sur dividende avant l'approbation des comptes de l'exercice. Le montant de ces acomptes ne peut excéder le montant du bénéfice ainsi défini.
Les modalités de mise en paiement des dividendes en numéraire sont fixées par décision de l'associé unique ou de la collectivité des associés délibérant dans les conditions fixées pour les décisions ordinaires ou à défaut par le président.
La mise en paiement des dividendes en numéraire doit avoir lieu dans un délai maximal de neuf mois après la clôture de l'exercice, sauf prolongation de ce délai par autorisation de justice.
En cas de pluralité d'associés, la collectivité des associés statuant sur les comptes de l'exercice clos a la faculté d'accorder à chaque associé, pour tout ou partie du dividende mis en distribution ou des acomptes sur dividende, une option entre le paiement du dividende en numéraire ou en actions.
L'offre de paiement du dividende en actions doit être faite simultanément à chaque associé. Le prix des actions ainsi émises, qui ne peut être inférieur au montant nominal, est fixé dans les conditions visées à l'article L. 232-19 du Code de commerce ; lorsque le montant des dividendes auquel il a droit ne correspond pas à un nombre entier d'actions, l'associé peut obtenir le nombre d'actions immédiatement supérieur en versant dans le délai d'un mois la différence en numéraire ou recevoir le nombre d'actions immédiatement inférieur complété d'une soulte en numéraire.
La demande de paiement du dividende en actions doit intervenir dans un délai fixé par la collectivité des associés, sans qu'il puisse être supérieur à trois mois à compter de la décision ; l'augmentation de capital de la société est réalisée du seul fait de cette demande et ne donne pas lieu aux formalités prévues aux articles L. 225-142, 191, L. 225-144 et L. 225-146 du Code de commerce.
Aucune répétition de dividende ne peut être exigée de l'associé unique ou des associés sauf lorsque la distribution a été effectuée en violation des dispositions légales et que la société établit que le ou les bénéficiaires avaient connaissance du caractère irrégulier de cette distribution au moment de celle-ci ou ne pouvaient l'ignorer compte tenu des circonstances. Le cas échéant, l'action en répétition est prescrite trois ans après la mise en paiement de ces dividendes. Les dividendes non réclamés dans les cinq ans de leur mise en paiement sont prescrits.

# ARTICLE 26 - CAPITAUX PROPRES INFÉRIEURS À LA MOITIÉ DU CAPITAL SOCIAL
Si, du fait des pertes constatées dans les documents comptables, les capitaux propres de la société deviennent inférieurs à la moitié du capital social, le président doit, dans les quatre mois qui suivent l'approbation des comptes ayant fait apparaître ces pertes, consulter l'associé unique ou la collectivité des associés, à l'effet de décider s'il y a lieu à dissolution anticipée de la société.
Il y aurait lieu à dissolution de la société, si la résolution soumise à l'associé unique ou au vote des associés tendant à la poursuite des activités sociales, ne recevait pas l'approbation de l'associé unique ou de la majorité des deux tiers des associés.
Si la dissolution n'est pas prononcée, le capital doit être réduit d'un montant égal à la perte constatée au plus tard lors de la clôture du second exercice social suivant celui au cours duquel les pertes portant atteinte au capital ont été constatées.
Dans tous les cas, la décision de l'associé unique ou de la collectivité des associés doit être publiée dans les conditions légales et réglementaires.
En cas d'inobservation de ces prescriptions, tout intéressé peut demander en justice la dissolution de la société.
Toutefois, le tribunal ne peut prononcer la dissolution si, au jour où il statue sur le fond, la régularisation a eu lieu.
Sous réserve des dispositions de l'article L. 224-2 du Code de commerce, il n'y a pas lieu à dissolution ou à réduction de capital si, dans le délai ci-dessus précisé, les capitaux propres viennent à être reconstitués pour une valeur supérieure à la moitié du capital social.

# ARTICLE 27 - TRANSFORMATION DE LA SOCIÉTÉ
La société peut se transformer en société d'une autre forme si, au moment de la transformation, elle a au moins deux ans d'existence et si elle a établi et fait approuver par l'associé unique ou les associés le bilan de ses deux premiers exercices.
La décision de transformation est prise sur le rapport du commissaire aux comptes de la société, lequel doit attester que les capitaux propres sont au moins égaux au capital social.

# ARTICLE 28 - DISSOLUTION - LIQUIDATION
La société est dissoute à l'expiration du terme fixé par les statuts, sauf prorogation, ou par décision de l'associé unique ou des associés délibérant collectivement dans les conditions fixées pour les décisions extraordinaires.
Les dispositions du premier alinéa de l'article 1844-5 du Code civil relatives à la dissolution judiciaire ne sont pas applicables.
La dissolution de la société en présence d'un associé unique entraîne la transmission universelle du patrimoine à ce dernier, sans qu'il y ait lieu à liquidation mais les créanciers peuvent faire opposition à cette dissolution comme relaté au deuxième alinéa de l'article 1844-5 précité.
En cas de pluralité d'associés, ces derniers délibérant collectivement règlent le mode de liquidation et nomment un ou plusieurs liquidateurs dont ils déterminent les pouvoirs et qui exercent leurs fonctions conformément à la législation en vigueur.
La personnalité morale de la société subsiste pour les besoins de sa liquidation jusqu'à la clôture de celle-ci, mais sa dénomination devra être suivie de la mention "société en liquidation" ainsi que du nom du liquidateur sur tous les actes et documents émanant de la société et destinés aux tiers.
Les actions demeurent négociables jusqu'à la clôture de la liquidation.

# ARTICLE 29 - CONTESTATIONS
Toutes les contestations qui pourraient s'élever pendant la durée de la société ou lors de sa liquidation entre la société, l'associé unique ou les associés concernant les affaires sociales, l'interprétation ou l'exécution des présents statuts, seront soumises à la procédure d'arbitrage.
Chacune des parties désigne un arbitre, les arbitres ainsi désignés en choisissent un autre, de sorte que le collège arbitral soit constitué en nombre impair. A défaut d'accord, le Président du Tribunal de commerce du lieu du siège social, saisi comme en matière de référé par une des parties ou un arbitre, procédera à cette désignation par voie d'ordonnance.
Les arbitres ne seront pas tenus de suivre les règles établies par les tribunaux. Ils statueront comme amiables compositeurs et en dernier ressort, les parties convenant de renoncer à la voie d'appel.
Le Président du Tribunal de commerce du lieu du siège social demeure compétent tant pour l'application des dispositions qui précèdent, que pour le règlement de toutes autres difficultés.

# ARTICLE 30 - NOMINATION DU PRÉSIDENT
[personne] {{soussigne}} nomme, pour la durée fixée à l'article 17, en qualité de premier président de la société :
[personne] {{president_nom_complet}}, {{president_naissance}}, demeurant {{president_adresse}}, de nationalité {{president_nationalite}}.
[personne] Le président ainsi nommé accepte les fonctions qui lui sont confiées et déclare, en ce qui le concerne, n'être atteint d'aucune incompatibilité ni d'aucune interdiction susceptibles d'empêcher sa nomination et l'exercice de ses fonctions.
[societe] La société {{presidente_nom}}, {{presidente_forme}} au capital de {{presidente_capital}}, sise {{presidente_siege}}, immatriculée au Registre du commerce et des sociétés {{du_rcs}} sous le numéro {{presidente_siren}}, représentée par {{presidente_representant}}, en qualité de {{presidente_qualite}}, est nommée premier président de la société par {{le_soussigne}}, pour la durée fixée à l'article 17.
[societe] La société ainsi nommée accepte ces fonctions par son représentant, qui déclare que ni elle ni lui ne sont atteints d'une incompatibilité ou d'une interdiction susceptible d'empêcher cette nomination et l'exercice de ces fonctions.
[separe] Le premier président est nommé par décision de l'associé unique, dans un acte séparé, dans les conditions prévues à l'article 17.
[nomme] En compensation de la responsabilité et de la charge attachées à ses fonctions, le président {{remuneration_president}}.

# ARTICLE 31 - NOMINATION DES COMMISSAIRES AUX COMPTES
{{soussigne}} a décidé de ne nommer aucun commissaire aux comptes.

# ARTICLE 32 - REPRISE DES ENGAGEMENTS ACCOMPLIS POUR LE COMPTE DE LA SOCIÉTÉ AVANT LA SIGNATURE DES STATUTS
Conformément à la loi, la société ne jouira de la personnalité morale qu'à compter du jour de son immatriculation au Registre du commerce et des sociétés.
Cependant, il a été accompli dès avant la signature des présents statuts, pour le compte de la société en formation, des actes énoncés dans un état annexé aux présents statuts, indiquant pour chacun d'eux l'engagement qui en résulterait pour la société.
Cet état a été déposé dans les délais légaux au lieu du futur siège social à la disposition de l'associé unique qui a pu en prendre connaissance, ainsi qu'il est reconnu par la signature des présents statuts.
La signature des présents statuts vaudra reprise par la société de ces engagements qui seront réputés avoir été souscrits par elle dès son origine, et ce, dès qu'elle aura été immatriculée au Registre du commerce et des sociétés.

# ARTICLE 33 - MANDAT POUR ACCOMPLIR DES ACTES POUR LE COMPTE DE LA SOCIÉTÉ APRÈS SIGNATURE DES STATUTS ET AVANT L'IMMATRICULATION AU REGISTRE DU COMMERCE ET DES SOCIÉTÉS
En attendant l'accomplissement de la formalité d'immatriculation de la société au Registre du commerce et des sociétés, l'associé unique donne mandat à {{mandataire_nom_complet}} et lui délègue spécialement tous pouvoirs à l'effet de passer et conclure au nom et pour le compte de la société tous actes.
Du seul fait de l'immatriculation de la société au Registre du commerce et des sociétés, les engagements résultant de ces actes seront repris, rétroactivement, dès leur naissance et de plein droit, par la société.

# ARTICLE 34 - FRAIS
À compter de l'immatriculation, tous les frais relatifs à la constitution seront pris en charge par la société qui devra les amortir avant toute distribution de bénéfices et au plus tard dans le délai de cinq ans.

[provisoire] Fait en autant d'exemplaires que requis par la loi, à ……………………, le …………………… (à remplir le jour de la signature)
[definitif] Fait en autant d'exemplaires que requis par la loi, à {{signature_ville}}, le {{signature_date}}
{{associe_nom_complet}}, associé unique
Signature :
[personne] {{president_nom_complet}}, président, avec la mention « Bon pour acceptation des fonctions de président »
[personne] Signature :
[societe] {{presidente_nom}}, président, représentée par {{presidente_representant}}, avec la mention « Bon pour acceptation des fonctions de président »
[societe] Signature :

# ANNEXE - ÉTAT DES ACTES ACCOMPLIS POUR LE COMPTE DE LA SOCIÉTÉ EN FORMATION
Actes accomplis avant la signature des statuts, visés à l'article 32 :
{{actes_accomplis}}
`;
